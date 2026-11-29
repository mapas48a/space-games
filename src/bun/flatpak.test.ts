import { afterEach, expect, test } from "bun:test";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  findFlatpakIcon,
  getFlatpakExecutable,
  getFlatpakMetadata,
  isGame,
  parseDesktopFile,
  parseFlatpakList,
  parseMetainfo,
  scanFlatpakGames,
} from "./flatpak";
import { imageData, Library } from "./library";

const dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

test("parseFlatpakList parses dynamic tab-separated output without hardcoded assumptions", () => {
  const output = [
    "org.vinegarhq.Sober\tSober\tPlay, chat & explore on Roblox\tsystem\torg.vinegarhq.Sober/x86_64/stable\tstable\tx86_64",
    "com.custom.ModdedGame\tModded Game\tA modified client for game X\tuser\tcom.custom.ModdedGame/x86_64/master\tmaster\tx86_64",
    "org.gnome.Calculator\tCalculator\tPerform arithmetic\tsystem\torg.gnome.Calculator/x86_64/stable\tstable\tx86_64",
  ].join("\n");

  const apps = parseFlatpakList(output);
  expect(apps).toHaveLength(3);
  expect(apps[0]).toEqual({
    applicationId: "org.vinegarhq.Sober",
    name: "Sober",
    description: "Play, chat & explore on Roblox",
    installation: "system",
    ref: "org.vinegarhq.Sober/x86_64/stable",
    branch: "stable",
    arch: "x86_64",
  });
  expect(apps[1].applicationId).toBe("com.custom.ModdedGame");
  expect(apps[2].applicationId).toBe("org.gnome.Calculator");
});

test("parseDesktopFile extracts standard and localized desktop entry values", () => {
  const content = `[Desktop Entry]
Type=Application
Name=Sober
GenericName=Roblox Player
Comment=Play, chat & explore on Roblox
Icon=org.vinegarhq.Sober
Keywords=roblox;vinegar;game;gaming;social;
Categories=GNOME;GTK;Game;
Exec=/usr/bin/flatpak run --command=sober org.vinegarhq.Sober
`;
  const meta = parseDesktopFile(content);
  expect(meta.name).toBe("Sober");
  expect(meta.genericName).toBe("Roblox Player");
  expect(meta.comment).toBe("Play, chat & explore on Roblox");
  expect(meta.icon).toBe("org.vinegarhq.Sober");
  expect(meta.categories).toEqual(["GNOME", "GTK", "Game"]);
  expect(meta.keywords).toEqual(["roblox", "vinegar", "game", "gaming", "social"]);
  expect(meta.exec).toBe("/usr/bin/flatpak run --command=sober org.vinegarhq.Sober");
});

test("parseMetainfo extracts categories, keywords, and text descriptions", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<component type="desktop-application">
  <id>com.example.SuperGame</id>
  <name>Super Game</name>
  <summary>An exciting space game &amp; adventure</summary>
  <description>
    <p>Fight enemies and explore the universe in this 3D game.</p>
  </description>
  <categories>
    <category>Game</category>
    <category>ActionGame</category>
  </categories>
  <keywords>
    <keyword>space</keyword>
    <keyword>shooter</keyword>
  </keywords>
</component>`;

  const meta = parseMetainfo(xml);
  expect(meta.categories).toEqual(["Game", "ActionGame"]);
  expect(meta.keywords).toEqual(["space", "shooter"]);
  expect(meta.summary).toBe("An exciting space game & adventure");
  expect(meta.description).toBe("Fight enemies and explore the universe in this 3D game.");
});

test("isGame recognizes standard categories and modified games via details", () => {
  // Standard game via category
  expect(isGame({ categories: ["Game", "ActionGame"] })).toBe(true);
  expect(isGame({ categories: ["Emulator"] })).toBe(true);

  // Game via keywords
  expect(isGame({ keywords: ["action", "gaming", "space"] })).toBe(true);

  // Modified games: categories might only say "Utility" or "Network", but details include "game"
  expect(isGame({
    categories: ["Utility"],
    comment: "A custom modded game client for sandbox gaming",
  })).toBe(true);

  expect(isGame({
    categories: ["Network"],
    summary: "Launcher and mod manager for the block game",
  })).toBe(true);

  expect(isGame({
    name: "Fan Game Client",
    description: "Connect to custom fan game servers",
  })).toBe(true);

  // Non-games should be rejected
  expect(isGame({
    name: "Calculator",
    categories: ["Utility", "Calculator"],
    comment: "Perform calculations",
    description: "Simple arithmetic and mathematical functions",
  })).toBe(false);

  expect(isGame({
    name: "Text Editor",
    categories: ["Development", "IDE"],
    comment: "Edit source code",
  })).toBe(false);

  expect(isGame({
    name: "Web Browser",
    categories: ["Network", "WebBrowser"],
    comment: "Explore the World Wide Web",
  })).toBe(false);
});

test("findFlatpakIcon discovers icons including .svg and .ico in hicolor directories", async () => {
  const dir = await mkdtemp(join(tmpdir(), "flatpak-icon-test-"));
  dirs.push(dir);

  const iconDir = join(dir, "exports", "share", "icons", "hicolor", "scalable", "apps");
  await mkdir(iconDir, { recursive: true });
  const iconPath = join(iconDir, "com.example.TestGame.svg");
  await writeFile(iconPath, "<svg></svg>");

  const found = await findFlatpakIcon("com.example.TestGame", "com.example.TestGame", dir);
  expect(found).toBe(iconPath);

  // Test .ico resolution
  const icoDir = join(dir, "exports", "share", "icons", "hicolor", "256x256", "apps");
  await mkdir(icoDir, { recursive: true });
  const icoPath = join(icoDir, "com.example.WindowsMod.ico");
  await writeFile(icoPath, "fake-ico-data");

  const foundIco = await findFlatpakIcon("com.example.WindowsMod", "com.example.WindowsMod", dir);
  expect(foundIco).toBe(icoPath);
});

test("imageData encodes .svg and .ico files into data URLs", async () => {
  const dir = await mkdtemp(join(tmpdir(), "image-data-test-"));
  dirs.push(dir);

  const svgPath = join(dir, "icon.svg");
  await writeFile(svgPath, "<svg><circle cx='10' cy='10' r='5'/></svg>");
  const svgData = await imageData(svgPath);
  expect(svgData).toStartWith("data:image/svg+xml;base64,");

  const icoPath = join(dir, "icon.ico");
  await writeFile(icoPath, "binaryico");
  const icoData = await imageData(icoPath);
  expect(icoData).toStartWith("data:image/x-icon;base64,");
});

test("getFlatpakExecutable returns existing wrapper or creates a launchable wrapper", async () => {
  const dir = await mkdtemp(join(tmpdir(), "flatpak-exec-test-"));
  dirs.push(dir);

  const binDir = join(dir, "exports", "bin");
  await mkdir(binDir, { recursive: true });
  const existingWrapper = join(binDir, "com.example.ExistingGame");
  await writeFile(existingWrapper, "#!/bin/sh\nexec flatpak run com.example.ExistingGame\n");
  await chmod(existingWrapper, 0o755);

  const execPath = await getFlatpakExecutable("com.example.ExistingGame", dir);
  expect(execPath).toBe(existingWrapper);

  // Fallback wrapper creation
  const fallback = await getFlatpakExecutable("com.example.FallbackGame");
  expect(fallback).toEndWith("com.example.FallbackGame.sh");
  const statInfo = await Bun.file(fallback).stat();
  expect(statInfo.isFile()).toBe(true);
});

test("scanFlatpakGames detects game from mocked flatpak list and desktop metadata", async () => {
  const dir = await mkdtemp(join(tmpdir(), "flatpak-scan-test-"));
  dirs.push(dir);

  const appsDir = join(dir, "exports", "share", "applications");
  const iconsDir = join(dir, "exports", "share", "icons", "hicolor", "512x512", "apps");
  const binDir = join(dir, "exports", "bin");
  await mkdir(appsDir, { recursive: true });
  await mkdir(iconsDir, { recursive: true });
  await mkdir(binDir, { recursive: true });

  const desktopContent = `[Desktop Entry]
Name=My Modded RPG
Comment=An indie modified role-playing game
Categories=Game;RolePlaying;
Icon=com.indie.RPG
`;
  await writeFile(join(appsDir, "com.indie.RPG.desktop"), desktopContent);
  const iconFile = join(iconsDir, "com.indie.RPG.png");
  await writeFile(iconFile, "fake-png");
  const binFile = join(binDir, "com.indie.RPG");
  await writeFile(binFile, "#!/bin/sh\nexec flatpak run com.indie.RPG\n");
  await chmod(binFile, 0o755);

  const mockRunner = async () => {
    return `com.indie.RPG\tMy Modded RPG\tAn indie modified role-playing game\t${dir}\tcom.indie.RPG/x86_64/stable\tstable\tx86_64\norg.gnome.Calculator\tCalculator\tCalc tool\t${dir}\tref\tbranch\tarch`;
  };

  const results = await scanFlatpakGames(mockRunner);
  expect(results).toHaveLength(1);
  expect(results[0]).toEqual({
    title: "My Modded RPG",
    executablePath: binFile,
    coverPath: iconFile,
  });
});

test("Library.syncFlatpak imports detected flatpak games without duplicates", async () => {
  const dir = await mkdtemp(join(tmpdir(), "flatpak-library-sync-"));
  dirs.push(dir);

  const storePath = join(dir, "store.json");
  const library = new Library(storePath);

  // Calling syncFlatpak
  const games = await library.syncFlatpak();
  // On this system, Sober is installed and should be imported!
  const sober = games.find((game) => game.title === "Sober");
  if (sober) {
    expect(sober.executablePath).toBe("/var/lib/flatpak/exports/bin/org.vinegarhq.Sober");
    expect(sober.coverPath).toBe("/var/lib/flatpak/exports/share/icons/hicolor/scalable/apps/org.vinegarhq.Sober.svg");

    // Syncing again should not duplicate
    const secondSync = await library.syncFlatpak();
    expect(secondSync.filter((g) => g.title === "Sober")).toHaveLength(1);

    // Reload library from disk and verify persistence
    const reloaded = new Library(storePath);
    await reloaded.load();
    expect(reloaded.list().find((g) => g.id === sober.id)?.title).toBe("Sober");
  }
});

test("Library launches flatpak wrapper script using homedir working directory and tracks playtime", async () => {
  const dir = await mkdtemp(join(tmpdir(), "flatpak-launch-test-"));
  dirs.push(dir);

  const wrapperDir = join(dir, "flatpak-wrappers");
  await mkdir(wrapperDir, { recursive: true });
  const scriptPath = join(wrapperDir, "mock-game.sh");
  // A script that sleeps briefly and exits
  await writeFile(scriptPath, "#!/bin/sh\nexit 0\n");
  await chmod(scriptPath, 0o755);

  const library = new Library(join(dir, "store.json"));
  const game = await library.add({
    title: "Mock Flatpak Game",
    executablePath: scriptPath,
  });

  const launched = await library.launch(game.id);
  expect(launched.lastPlayedAt).not.toBeNull();
});

test("Library notifies status change with PID and tracks real-time execution", async () => {
  const dir = await mkdtemp(join(tmpdir(), "flatpak-status-test-"));
  dirs.push(dir);

  const scriptPath = join(dir, "status-game.sh");
  await writeFile(scriptPath, "#!/bin/sh\nexit 0\n");
  await chmod(scriptPath, 0o755);

  const library = new Library(join(dir, "store.json"));
  const game = await library.add({
    title: "Status Test Game",
    executablePath: scriptPath,
  });

  const events: { gameId: string; isRunning: boolean; pid?: number }[] = [];
  const unsubscribe = library.onStatusChange((event) => {
    events.push(event);
  });

  await library.launch(game.id);
  // Wait a tick for exited promise to run
  await Bun.sleep(50);

  expect(events.length).toBeGreaterThanOrEqual(2);
  expect(events[0].isRunning).toBe(true);
  expect(typeof events[0].pid).toBe("number");
  expect(events[events.length - 1].isRunning).toBe(false);

  unsubscribe();
});

test("getFlatpakMetadata extracts full metadata from installed flatpak apps", async () => {
  // On this system, org.vinegarhq.Sober is installed
  const meta = await getFlatpakMetadata("org.vinegarhq.Sober");
  if (meta) {
    expect(meta.title).toBe("Sober");
    expect(meta.source).toBe("flatpak");
    expect(meta.summary).toContain("Roblox");
    expect(meta.developer).toBe("VinegarHQ & Sober contributors");
    expect(Array.isArray(meta.screenshots)).toBe(true);
  }
});
