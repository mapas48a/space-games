import { access, chmod, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { homedir, platform, tmpdir } from "node:os";
import { basename, isAbsolute, join } from "node:path";
import type { ExecutableCandidate, GameMetadata } from "../shared/rpc";

export type FlatpakApp = {
  applicationId: string;
  name: string;
  description: string;
  installation: string;
  ref: string;
  branch: string;
  arch: string;
};

export type FlatpakMetadata = {
  name?: string | null;
  genericName?: string | null;
  comment?: string | null;
  description?: string | null;
  summary?: string | null;
  details?: string | null;
  categories?: string[];
  keywords?: string[];
  icon?: string | null;
  exec?: string | null;
  developer?: string | null;
  screenshots?: string[];
  homepage?: string | null;
};

export type FlatpakRunner = (args: string[]) => Promise<string | null>;

export async function defaultFlatpakRunner(args: string[]): Promise<string | null> {
  if (platform() !== "linux") return null;
  try {
    const proc = Bun.spawn(["flatpak", ...args], { stdout: "pipe", stderr: "pipe" });
    const text = await new Response(proc.stdout).text();
    const code = await proc.exited;
    return code === 0 ? text : null;
  } catch {
    return null;
  }
}

export function parseFlatpakList(output: string): FlatpakApp[] {
  const lines = output.trim().split(/\r?\n/).filter((line) => line.trim().length > 0);
  const apps: FlatpakApp[] = [];

  for (const line of lines) {
    const parts = line.split("\t");
    const applicationId = parts[0]?.trim();
    if (!applicationId || applicationId.startsWith("Application ID")) continue;

    apps.push({
      applicationId,
      name: parts[1]?.trim() || applicationId,
      description: parts[2]?.trim() || "",
      installation: parts[3]?.trim() || "system",
      ref: parts[4]?.trim() || "",
      branch: parts[5]?.trim() || "stable",
      arch: parts[6]?.trim() || "",
    });
  }

  return apps;
}

export function parseDesktopFile(content: string): FlatpakMetadata {
  const metadata: FlatpakMetadata = { categories: [], keywords: [] };
  const lines = content.split(/\r?\n/);
  let inEntry = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      inEntry = trimmed === "[Desktop Entry]";
      continue;
    }
    if (!inEntry || trimmed.startsWith("#") || !trimmed.includes("=")) continue;

    const eqIndex = trimmed.indexOf("=");
    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed.slice(eqIndex + 1).trim();

    if (key === "Name" && !metadata.name) metadata.name = value;
    else if (key === "GenericName") metadata.genericName = value;
    else if (key === "Comment") metadata.comment = value;
    else if (key === "Icon") metadata.icon = value;
    else if (key === "Exec") metadata.exec = value;
    else if (key === "Categories") {
      metadata.categories = value.split(";").map((item) => item.trim()).filter(Boolean);
    } else if (key === "Keywords") {
      metadata.keywords = value.split(";").map((item) => item.trim()).filter(Boolean);
    }
  }

  return metadata;
}

function unescapeXml(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'");
}

export function parseMetainfo(content: string): Partial<FlatpakMetadata> {
  const categories: string[] = [];
  const catMatches = content.matchAll(/<category>(.*?)<\/category>/gi);
  for (const match of catMatches) {
    const cat = match[1]?.trim();
    if (cat) categories.push(unescapeXml(cat));
  }

  const keywords: string[] = [];
  const kwMatches = content.matchAll(/<keyword>(.*?)<\/keyword>/gi);
  for (const match of kwMatches) {
    const kw = match[1]?.trim();
    if (kw) keywords.push(unescapeXml(kw));
  }

  const summaryMatch = content.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i);
  const summary = summaryMatch ? unescapeXml(summaryMatch[1].replace(/<[^>]+>/g, "").trim()) : null;

  const descMatch = content.match(/<description[^>]*>([\s\S]*?)<\/description>/i);
  const description = descMatch ? unescapeXml(descMatch[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()) : null;

  const devMatch = content.match(/<developer[^>]*>[\s\S]*?<name>([\s\S]*?)<\/name>/i);
  const developer = devMatch ? unescapeXml(devMatch[1].trim()) : null;

  const homepageMatch = content.match(/<url type="homepage"[^>]*>([\s\S]*?)<\/url>/i);
  const homepage = homepageMatch ? unescapeXml(homepageMatch[1].trim()) : null;

  const screenshots = [...content.matchAll(/<screenshot[^>]*>[\s\S]*?<image[^>]*>([\s\S]*?)<\/image>/gi)]
    .map((m) => unescapeXml(m[1].trim()))
    .filter(Boolean);

  return {
    categories: categories.length ? categories : undefined,
    keywords: keywords.length ? keywords : undefined,
    summary,
    description,
    developer,
    homepage,
    screenshots: screenshots.length ? screenshots : undefined,
  };
}

export function isGame(metadata: FlatpakMetadata): boolean {
  // Check standard freedesktop Categories (Game, ActionGame, Emulator, etc.)
  if (metadata.categories?.some((cat) => /game|emulator/i.test(cat))) {
    return true;
  }

  // Check Keywords
  if (metadata.keywords?.some((kw) => /\b(game|games|gaming|juego|juegos)\b|fangame|minigame|gameplay/i.test(kw))) {
    return true;
  }

  // Check details/description/comment/summary (including modified or custom game packages)
  const textFields = [
    metadata.genericName,
    metadata.comment,
    metadata.description,
    metadata.summary,
    metadata.details,
    metadata.name,
  ].filter(Boolean) as string[];

  const combined = textFields.join(" ").toLowerCase();
  return combined.includes("game") || combined.includes("juego") || combined.includes("emulator") || combined.includes("gaming");
}

async function fileExists(path: string): Promise<boolean> {
  try {
    const info = await stat(path);
    return info.isFile();
  } catch {
    return false;
  }
}

async function isExecutable(path: string): Promise<boolean> {
  try {
    const info = await stat(path);
    if (!info.isFile()) return false;
    await access(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function resolveInstallationDir(installation: string): string {
  if (installation === "system") return "/var/lib/flatpak";
  if (installation === "user") return join(homedir(), ".local", "share", "flatpak");
  if (isAbsolute(installation)) return installation;
  return "/var/lib/flatpak";
}

export async function findFlatpakIcon(
  appId: string,
  iconName?: string | null,
  installationDir?: string
): Promise<string | null> {
  if (iconName && isAbsolute(iconName) && await fileExists(iconName)) {
    return iconName;
  }

  const baseDirs: string[] = [];
  const instDir = installationDir ? resolveInstallationDir(installationDir) : "/var/lib/flatpak";

  baseDirs.push(
    join(instDir, "exports", "share", "icons", "hicolor"),
    join(instDir, "app", appId, "current", "active", "export", "share", "icons", "hicolor"),
    join(instDir, "app", appId, "current", "active", "files", "share", "icons", "hicolor"),
    join(homedir(), ".local", "share", "flatpak", "exports", "share", "icons", "hicolor"),
    "/var/lib/flatpak/exports/share/icons/hicolor",
    join(homedir(), ".local", "share", "icons", "hicolor"),
    "/usr/share/icons/hicolor"
  );

  const subdirs = [
    "512x512/apps",
    "256x256/apps",
    "128x128/apps",
    "scalable/apps",
    "64x64/apps",
    "48x48/apps",
    "32x32/apps",
    "16x16/apps",
    "apps",
  ];

  const extensions = [".png", ".svg", ".ico", ".webp", ".jpg", ".jpeg"];
  const namesToCheck: string[] = [];
  if (iconName) namesToCheck.push(iconName);
  namesToCheck.push(appId);
  const lastDot = appId.lastIndexOf(".");
  if (lastDot > 0 && lastDot < appId.length - 1) {
    namesToCheck.push(appId.slice(lastDot + 1));
  }

  for (const base of baseDirs) {
    for (const subdir of subdirs) {
      for (const name of namesToCheck) {
        for (const ext of extensions) {
          const candidate = join(base, subdir, `${name}${ext}`);
          if (await fileExists(candidate)) {
            return candidate;
          }
        }
      }
    }
  }

  // Look in app's export root or files root
  for (const candidatePath of [
    join(instDir, "app", appId, "current", "active", "export", "share", "pixmaps"),
    "/usr/share/pixmaps",
  ]) {
    for (const name of namesToCheck) {
      for (const ext of extensions) {
        const candidate = join(candidatePath, `${name}${ext}`);
        if (await fileExists(candidate)) {
          return candidate;
        }
      }
    }
  }

  return null;
}

export function defaultWrapperDir(): string {
  const base =
    platform() === "win32"
      ? process.env.APPDATA || join(homedir(), "AppData", "Roaming")
      : platform() === "darwin"
      ? join(homedir(), "Library", "Application Support")
      : process.env.XDG_DATA_HOME || join(homedir(), ".local", "share");
  return join(base, "launcher-games", "flatpak-wrappers");
}

export async function getFlatpakExecutable(
  appId: string,
  installationDir?: string,
  customWrapperDir?: string
): Promise<string> {
  const instDir = installationDir ? resolveInstallationDir(installationDir) : "/var/lib/flatpak";

  const potentialWrappers = [
    join(instDir, "exports", "bin", appId),
    join(instDir, "app", appId, "current", "active", "export", "bin", appId),
    `/var/lib/flatpak/exports/bin/${appId}`,
    join(homedir(), ".local", "share", "flatpak", "exports", "bin", appId),
  ];

  for (const candidate of potentialWrappers) {
    if (await isExecutable(candidate)) {
      return candidate;
    }
  }

  // Create a fallback wrapper script so it is a valid, launchable executable
  let wrapperDir = customWrapperDir || defaultWrapperDir();
  try {
    await mkdir(wrapperDir, { recursive: true });
  } catch {
    wrapperDir = join(tmpdir(), "launcher-games", "flatpak-wrappers");
    await mkdir(wrapperDir, { recursive: true });
  }

  const wrapperPath = join(wrapperDir, `${appId}.sh`);
  const content = `#!/bin/sh\nexec flatpak run "${appId}" "$@"\n`;
  await writeFile(wrapperPath, content, { mode: 0o755 });
  await chmod(wrapperPath, 0o755);
  return wrapperPath;
}

export async function scanFlatpakGames(runner = defaultFlatpakRunner): Promise<ExecutableCandidate[]> {
  const output = await runner([
    "list",
    "--app",
    "--columns=application:f,name:f,description:f,installation:f,ref:f,branch:f,arch:f",
  ]);

  if (!output) return [];

  const apps = parseFlatpakList(output);
  const games: ExecutableCandidate[] = [];

  for (const app of apps) {
    const instDir = resolveInstallationDir(app.installation);
    const desktopLocations = [
      join(instDir, "exports", "share", "applications", `${app.applicationId}.desktop`),
      join(instDir, "app", app.applicationId, "current", "active", "export", "share", "applications", `${app.applicationId}.desktop`),
      join(instDir, "app", app.applicationId, app.arch || "x86_64", app.branch || "stable", "active", "export", "share", "applications", `${app.applicationId}.desktop`),
      `/var/lib/flatpak/exports/share/applications/${app.applicationId}.desktop`,
      join(homedir(), ".local", "share", "flatpak", "exports", "share", "applications", `${app.applicationId}.desktop`),
      join(homedir(), ".local", "share", "applications", `${app.applicationId}.desktop`),
      `/usr/share/applications/${app.applicationId}.desktop`,
    ];

    let desktopMeta: FlatpakMetadata = {};
    for (const loc of desktopLocations) {
      try {
        const text = await readFile(loc, "utf8");
        desktopMeta = parseDesktopFile(text);
        break;
      } catch {
        // try next
      }
    }

    const metainfoLocations = [
      join(instDir, "exports", "share", "metainfo", `${app.applicationId}.metainfo.xml`),
      join(instDir, "exports", "share", "metainfo", `${app.applicationId}.appdata.xml`),
      join(instDir, "app", app.applicationId, "current", "active", "export", "share", "metainfo", `${app.applicationId}.metainfo.xml`),
      join(instDir, "app", app.applicationId, "current", "active", "export", "share", "appdata", `${app.applicationId}.appdata.xml`),
      `/var/lib/flatpak/exports/share/metainfo/${app.applicationId}.metainfo.xml`,
      join(homedir(), ".local", "share", "flatpak", "exports", "share", "metainfo", `${app.applicationId}.metainfo.xml`),
    ];

    let metainfoMeta: Partial<FlatpakMetadata> = {};
    for (const loc of metainfoLocations) {
      try {
        const text = await readFile(loc, "utf8");
        metainfoMeta = parseMetainfo(text);
        break;
      } catch {
        // try next
      }
    }

    const combinedMetadata: FlatpakMetadata = {
      name: desktopMeta.name || app.name,
      genericName: desktopMeta.genericName,
      comment: desktopMeta.comment || app.description,
      description: metainfoMeta.description || app.description,
      summary: metainfoMeta.summary || app.description,
      details: app.description,
      categories: [
        ...(desktopMeta.categories || []),
        ...(metainfoMeta.categories || []),
      ],
      keywords: [
        ...(desktopMeta.keywords || []),
        ...(metainfoMeta.keywords || []),
      ],
      icon: desktopMeta.icon || app.applicationId,
      exec: desktopMeta.exec,
    };

    if (isGame(combinedMetadata)) {
      const coverPath = await findFlatpakIcon(app.applicationId, combinedMetadata.icon, app.installation);
      const executablePath = await getFlatpakExecutable(app.applicationId, app.installation);
      const title = combinedMetadata.name || app.name || app.applicationId;

      games.push({
        title,
        executablePath,
        coverPath,
      });
    }
  }

  return games;
}

export function isFlatpakGame(path: string): boolean {
  return path.includes("/flatpak/") || path.includes("flatpak-wrappers") || /flatpak/i.test(path);
}

export async function getFlatpakMetadata(executablePathOrAppId: string): Promise<GameMetadata | null> {
  const name = basename(executablePathOrAppId.replace(/\\/g, "/")).replace(/\.sh$/i, "");
  const appId = name;

  const candidateLocations = [
    `/var/lib/flatpak/exports/share/metainfo/${appId}.metainfo.xml`,
    `/var/lib/flatpak/exports/share/metainfo/${appId}.appdata.xml`,
    join(homedir(), ".local", "share", "flatpak", "exports", "share", "metainfo", `${appId}.metainfo.xml`),
    join(homedir(), ".local", "share", "flatpak", "exports", "share", "metainfo", `${appId}.appdata.xml`),
    `/var/lib/flatpak/app/${appId}/current/active/export/share/metainfo/${appId}.metainfo.xml`,
    `/var/lib/flatpak/app/${appId}/current/active/export/share/metainfo/${appId}.appdata.xml`,
    join(homedir(), ".local", "share", "flatpak", "app", appId, "current", "active", "export", "share", "metainfo", `${appId}.metainfo.xml`),
  ];

  let metaXml: Partial<FlatpakMetadata> | null = null;
  for (const loc of candidateLocations) {
    try {
      const text = await readFile(loc, "utf8");
      metaXml = parseMetainfo(text);
      break;
    } catch {
      // try next
    }
  }

  const desktopLocations = [
    `/var/lib/flatpak/exports/share/applications/${appId}.desktop`,
    join(homedir(), ".local", "share", "flatpak", "exports", "share", "applications", `${appId}.desktop`),
    join(homedir(), ".local", "share", "applications", `${appId}.desktop`),
    `/usr/share/applications/${appId}.desktop`,
  ];

  let desktopMeta: FlatpakMetadata | null = null;
  for (const loc of desktopLocations) {
    try {
      const text = await readFile(loc, "utf8");
      desktopMeta = parseDesktopFile(text);
      break;
    } catch {
      // try next
    }
  }

  if (!metaXml && !desktopMeta) return null;

  const title = desktopMeta?.name || appId;
  const summary = metaXml?.summary || desktopMeta?.comment || null;
  const description = metaXml?.description || summary || null;
  const screenshots = metaXml?.screenshots || [];
  const coverUrl = screenshots[0] || null;

  return {
    title,
    summary,
    coverUrl,
    source: "flatpak",
    developer: metaXml?.developer || null,
    description,
    screenshots: screenshots.length ? screenshots : undefined,
    homepage: metaXml?.homepage || null,
  };
}
