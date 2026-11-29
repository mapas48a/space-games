import { access, mkdir, open, readFile, readdir, rename, stat, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { homedir, platform } from "node:os";
import { basename, dirname, extname, isAbsolute, join, resolve } from "node:path";
import type { ExecutableCandidate, Folder, FolderSyncResult, Game } from "../shared/rpc";
import { scanFlatpakGames } from "./flatpak";

type StoredGame = Omit<Game, "isRunning">;
type Input = { title: string; executablePath: string; coverPath?: string | null };
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
function isStoredGame(v: unknown): v is StoredGame {
  return isRecord(v) && typeof v.id === "string" && typeof v.title === "string" && typeof v.executablePath === "string" && (typeof v.coverPath === "string" || v.coverPath === null) && typeof v.playtimeSeconds === "number" && Number.isFinite(v.playtimeSeconds) && v.playtimeSeconds >= 0 && (typeof v.lastPlayedAt === "string" || v.lastPlayedAt === null);
}
function isFolder(v: unknown): v is Folder {
  return isRecord(v) && typeof v.id === "string" && typeof v.title === "string" && typeof v.directoryPath === "string" && (typeof v.coverPath === "string" || v.coverPath === null);
}
export async function imageData(path: string): Promise<string | null> {
  const mime: Record<string, string> = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
  };
  const type = mime[extname(path).toLowerCase()];
  if (!type) return null;
  try { const info = await stat(path); if (!info.isFile() || info.size > 10 * 1024 * 1024) return null; return `data:${type};base64,${(await readFile(path)).toString("base64")}`; } catch { return null; }
}
export class ImagePreview {
  private selected = new Set<string>();
  select(path: string): void { this.selected.add(path); }
  async preview(path: string): Promise<string | null> {
    return this.selected.has(path) ? imageData(path) : null;
  }
}
export function defaultStorePath(): string {
  const base = platform() === "win32" ? process.env.APPDATA || join(homedir(), "AppData", "Roaming") : platform() === "darwin" ? join(homedir(), "Library", "Application Support") : process.env.XDG_DATA_HOME || join(homedir(), ".local", "share");
  return join(base, "launcher-games", "library.json");
}
function requiredString(value: unknown, name: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${name} is required`);
  return value.trim();
}
async function windowsExecutable(path: string): Promise<boolean> {
  if (!/\.exe$/i.test(path)) return false;
  try {
    const file = await open(path, "r");
    try {
      const header = Buffer.alloc(64);
      if ((await file.read(header, 0, header.length, 0)).bytesRead !== header.length || header.toString("ascii", 0, 2) !== "MZ") return false;
      const offset = header.readUInt32LE(60);
      if (offset < 64 || offset > 16 * 1024 * 1024) return false;
      const signature = Buffer.alloc(4);
      return (await file.read(signature, 0, 4, offset)).bytesRead === 4 && signature.equals(Buffer.from([0x50, 0x45, 0, 0]));
    } finally { await file.close(); }
  } catch { return false; }
}
async function executable(path: string): Promise<boolean> {
  try {
    const info = await stat(path);
    if (!info.isFile()) return false;
    if (await windowsExecutable(path)) return true;
    if (platform() === "win32" || /\.(exe|com)$/i.test(path)) return false;
    await access(path, constants.X_OK);
    return true;
  } catch { return false; }
}
function absolutePath(value: unknown, name: string): string {
  const path = requiredString(value, name);
  if (!isAbsolute(path)) throw new Error(`${name} must be an absolute path`);
  return resolve(path);
}
export class Library {
  private games: StoredGame[] = [];
  private folders: Folder[] = [];
  private running = new Map<string, number>();
  private pids = new Map<string, number>();
  private writes: Promise<void> = Promise.resolve();
  private syncs: Promise<void> = Promise.resolve();
  private statusListeners = new Set<(event: { gameId: string; isRunning: boolean; playtimeSeconds: number; pid?: number }) => void>();
  private playtimeListeners = new Set<(gameId: string, elapsedSeconds: number) => void>();
  constructor(private readonly storePath = defaultStorePath()) {}
  async load(): Promise<void> {
    let raw: string;
    try { raw = await readFile(this.storePath, "utf8"); }
    catch (error) { if (isRecord(error) && error.code === "ENOENT") return; throw error; }
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || data.version !== 1 || !Array.isArray(data.games) || !data.games.every(isStoredGame) || (data.folders !== undefined && (!Array.isArray(data.folders) || !data.folders.every(isFolder)))) throw new Error("Invalid launcher library file");
    this.games = data.games;
    this.folders = data.folders ?? [];
  }
  private save(): Promise<void> {
    const json = JSON.stringify({ version: 1, games: this.games, folders: this.folders }, null, 2);
    const write = async () => {
      await mkdir(dirname(this.storePath), { recursive: true });
      const temp = `${this.storePath}.${crypto.randomUUID()}.tmp`;
      await writeFile(temp, json, { mode: 0o600 });
      await rename(temp, this.storePath);
    };
    const result = this.writes.then(write);
    this.writes = result.catch(() => {});
    return result;
  }
  private view(game: StoredGame): Game {
    const started = this.running.get(game.id);
    return { ...game, isRunning: started !== undefined, playtimeSeconds: game.playtimeSeconds + (started === undefined ? 0 : Math.max(0, Math.floor((Date.now() - started) / 1000))) };
  }
  listFolders(): Folder[] { return this.folders.map((folder) => ({ ...folder })); }
  private getFolder(id: unknown): Folder {
    const folder = this.folders.find((item) => item.id === requiredString(id, "id"));
    if (!folder) throw new Error("Folder not found");
    return folder;
  }
  private async validateFolder(input: Omit<Folder, "id" | "coverPath"> & { coverPath?: string | null }): Promise<Omit<Folder, "id">> {
    const title = requiredString(input.title, "title");
    const directoryPath = absolutePath(input.directoryPath, "directoryPath");
    if (!(await stat(directoryPath)).isDirectory()) throw new Error("Not a directory");
    const coverPath = input.coverPath == null || input.coverPath === "" ? null : absolutePath(input.coverPath, "coverPath");
    if (coverPath && !(await stat(coverPath)).isFile()) throw new Error("Cover is not a file");
    return { title, directoryPath, coverPath };
  }
  async addFolder(input: Omit<Folder, "id" | "coverPath"> & { coverPath?: string | null }): Promise<Folder> {
    const fields = await this.validateFolder(input);
    if (this.folders.some((folder) => folder.directoryPath === fields.directoryPath)) throw new Error("Directory already in library");
    const folder = { id: crypto.randomUUID(), ...fields };
    this.folders.push(folder); await this.save(); return { ...folder };
  }
  async updateFolder(input: Omit<Folder, "coverPath"> & { coverPath?: string | null }): Promise<Folder> {
    const folder = this.getFolder(input.id);
    const fields = await this.validateFolder(input);
    if (this.folders.some((item) => item.id !== folder.id && item.directoryPath === fields.directoryPath)) throw new Error("Directory already in library");
    Object.assign(folder, fields); await this.save(); return { ...folder };
  }
  async removeFolder(id: string): Promise<boolean> {
    const index = this.folders.findIndex((folder) => folder.id === id);
    if (index < 0) return false;
    this.folders.splice(index, 1); await this.save(); return true;
  }
  async folderCover(id: string): Promise<string | null> {
    const path = this.getFolder(id).coverPath;
    return path ? imageData(path) : null;
  }
  syncFolders(): Promise<FolderSyncResult> {
    const result = this.syncs.then(() => this.syncFoldersOnce());
    this.syncs = result.then(() => {}, () => {});
    return result;
  }
  private async syncFoldersOnce(): Promise<FolderSyncResult> {
    const folders: FolderSyncResult["folders"] = [];
    const added: StoredGame[] = [];
    for (const folder of this.listFolders()) {
      try {
        const candidates = await scanDirectory(folder.directoryPath, this.games);
        let imported = 0;
        for (const candidate of candidates) {
          const path = resolve(candidate.executablePath);
          if (this.games.some((game) => resolve(game.executablePath) === path)) continue;
          const game = { id: crypto.randomUUID(), ...candidate, executablePath: path, playtimeSeconds: 0, lastPlayedAt: null };
          this.games.push(game);
          added.push(game);
          imported++;
        }
        folders.push({ folderId: folder.id, path: folder.directoryPath, imported, error: null });
      } catch (error) {
        folders.push({ folderId: folder.id, path: folder.directoryPath, imported: 0, error: error instanceof Error ? error.message : String(error) });
      }
    }
    if (added.length) {
      try { await this.save(); }
      catch (error) {
        this.games = this.games.filter((game) => !added.includes(game));
        throw error;
      }
    }
    return { games: this.list(), folders };
  }
  syncFlatpak(): Promise<Game[]> {
    const result = this.syncs.then(() => this.syncFlatpakOnce());
    this.syncs = result.then(() => {}, () => {});
    return result;
  }
  private async syncFlatpakOnce(): Promise<Game[]> {
    const candidates = await scanFlatpakGames();
    const added: StoredGame[] = [];
    for (const candidate of candidates) {
      const path = resolve(candidate.executablePath);
      if (this.games.some((game) => resolve(game.executablePath) === path)) continue;
      const game: StoredGame = { id: crypto.randomUUID(), ...candidate, executablePath: path, playtimeSeconds: 0, lastPlayedAt: null };
      this.games.push(game);
      added.push(game);
    }
    if (added.length) {
      try {
        await this.save();
      } catch (error) {
        this.games = this.games.filter((game) => !added.includes(game));
        throw error;
      }
    }
    return this.list();
  }
  list(): Game[] { return this.games.map((game) => this.view(game)); }
  private get(id: unknown): StoredGame {
    const game = this.games.find((item) => item.id === requiredString(id, "id"));
    if (!game) throw new Error("Game not found");
    return game;
  }
  private async validate(input: Input): Promise<Pick<StoredGame, "title" | "executablePath" | "coverPath">> {
    const title = requiredString(input.title, "title");
    const executablePath = absolutePath(input.executablePath, "executablePath");
    if (!await executable(executablePath)) throw new Error("Executable not found or not executable");
    const coverPath = input.coverPath == null || input.coverPath === "" ? null : absolutePath(input.coverPath, "coverPath");
    if (coverPath && !(await stat(coverPath)).isFile()) throw new Error("Cover is not a file");
    return { title, executablePath, coverPath };
  }
  async add(input: Input): Promise<Game> {
    const fields = await this.validate(input);
    if (this.games.some((game) => game.executablePath === fields.executablePath)) throw new Error("Executable already in library");
    const game: StoredGame = { id: crypto.randomUUID(), ...fields, playtimeSeconds: 0, lastPlayedAt: null };
    this.games.push(game); await this.save(); return this.view(game);
  }
  async update(input: Input & { id: string }): Promise<Game> {
    const game = this.get(input.id);
    const fields = await this.validate(input);
    if (this.games.some((item) => item.id !== game.id && item.executablePath === fields.executablePath)) throw new Error("Executable already in library");
    Object.assign(game, fields); await this.save(); return this.view(game);
  }
  async remove(id: string): Promise<boolean> {
    if (this.running.has(id)) throw new Error("Cannot remove a running game");
    const index = this.games.findIndex((game) => game.id === id);
    if (index < 0) return false;
    this.games.splice(index, 1); await this.save(); return true;
  }
  async cover(id: string): Promise<string | null> {
    const path = this.get(id).coverPath;
    if (!path) return null;
    return imageData(path);
  }
  onStatusChange(listener: (event: { gameId: string; isRunning: boolean; playtimeSeconds: number; pid?: number }) => void): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }
  onPlaytime(listener: (gameId: string, elapsedSeconds: number) => void): () => void {
    this.playtimeListeners.add(listener);
    return () => this.playtimeListeners.delete(listener);
  }
  private notifyStatus(gameId: string, isRunning: boolean, playtimeSeconds: number, pid?: number): void {
    const event = { gameId, isRunning, playtimeSeconds, pid };
    for (const listener of this.statusListeners) {
      try { listener(event); } catch { /* ignore error in listener */ }
    }
  }
  getRunningStatus(id: string): { isRunning: boolean; pid?: number; playtimeSeconds: number } {
    const game = this.get(id);
    const view = this.view(game);
    return {
      isRunning: view.isRunning,
      pid: this.pids.get(id),
      playtimeSeconds: view.playtimeSeconds,
    };
  }
  async launch(id: string): Promise<Game> {
    const game = this.get(id);
    if (this.running.has(id)) throw new Error("Game is already running");
    if (!await executable(game.executablePath)) throw new Error("Executable not found or not executable");
    // Reserve before spawning so simultaneous RPC requests cannot launch twice.
    if (this.running.has(id)) throw new Error("Game is already running");
    const started = Date.now(); this.running.set(id, started);
    let child: ReturnType<typeof Bun.spawn>;
    try {
      const windows = await windowsExecutable(game.executablePath);
      const isFlatpak = game.executablePath.includes("/flatpak/") || game.executablePath.includes("flatpak-wrappers");
      const command = windows && platform() !== "win32" ? ["wine", game.executablePath] : [game.executablePath];
      const cwd = isFlatpak ? homedir() : dirname(game.executablePath);
      child = Bun.spawn(command, { cwd, stdin: "ignore", stdout: "ignore", stderr: "ignore" });
      if (child.pid) {
        this.pids.set(id, child.pid);
      }
    } catch (error) { this.running.delete(id); this.pids.delete(id); throw error; }
    game.lastPlayedAt = new Date(started).toISOString();
    this.notifyStatus(id, true, game.playtimeSeconds, child.pid);
    void child.exited.then(async () => {
      this.running.delete(id);
      this.pids.delete(id);
      const elapsed = Math.max(0, Math.floor((Date.now() - started) / 1000));
      game.playtimeSeconds += elapsed;
      for (const listener of this.playtimeListeners) {
        try { listener(id, elapsed); } catch { /* ignore error in listener */ }
      }
      await this.save();
      this.notifyStatus(id, false, game.playtimeSeconds);
    }).catch((error: unknown) => console.error("Could not save playtime", error));
    await this.save(); return this.view(game);
  }
}

function normalizedName(path: string): string {
  return basename(path, extname(path)).normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

// These names and directories commonly contain installers, runtimes, or tools, not games.
const auxiliaryName = /(?:^|[\s._-])(unins(?:tall)?\d*|install(?:er)?|setup|update(?:r)?|repair|crash(?:handler|reporter)?|redist|vcredist|dxsetup|unitycrashhandler\d*|helper|config(?:uration)?|server)(?:$|[\s._-])/i;
const auxiliaryDirectory = /^(?:_?commonredist|redist|redistributables|support|dependencies|prerequisites|resources|crashpad|tools)$/i;
function isCandidateName(name: string): boolean {
  const stem = basename(name, extname(name));
  const extension = extname(name).toLowerCase();
  return !auxiliaryName.test(stem) && !/^(?:unins\d*|vcredist.*|dxsetup|unitycrashhandler.*)$/i.test(stem)
    && ["", ".exe", ".sh", ".appimage"].includes(extension);
}

export async function scanDirectory(directory: string, metadata: readonly Pick<Game, "title" | "executablePath" | "coverPath">[] = []): Promise<ExecutableCandidate[]> {
  const root = absolutePath(directory, "directory");
  if (!(await stat(root)).isDirectory()) throw new Error("Not a directory");
  const results: ExecutableCandidate[] = [];
  let visited = 0;
  async function visit(dir: string, depth: number): Promise<void> {
    if (depth > 3 || visited >= 5000 || results.length >= 500) return;
    const entries = await readdir(dir, { withFileTypes: true });
    const images = entries.filter((entry) => entry.isFile() && !entry.name.startsWith(".") && /\.(png|jpe?g|webp|gif)$/i.test(entry.name));
    for (const entry of entries) {
      if (++visited > 5000 || results.length >= 500) break;
      if (entry.name.startsWith(".")) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory() && !auxiliaryDirectory.test(entry.name)) await visit(path, depth + 1);
      else if (entry.isFile() && isCandidateName(entry.name) && await executable(path)) {
        const name = normalizedName(entry.name);
        const matches = name ? metadata.filter((game) => normalizedName(game.executablePath) === name) : [];
        // Avoid guessing when multiple saved games share an executable name.
        const match = matches.length === 1 ? matches[0] : undefined;
        const image = images.find((item) => name && normalizedName(item.name) === name)
          ?? images.find((item) => ["cover", "folder"].includes(normalizedName(item.name)));
        results.push({ title: match?.title ?? basename(entry.name, extname(entry.name)).replace(/[_-]+/g, " "), executablePath: path, coverPath: image ? join(dir, image.name) : match?.coverPath ?? null });
      }
    }
  }
  await visit(root, 0); return results;
}
export async function discoverGames(metadata: readonly Pick<Game, "title" | "executablePath" | "coverPath">[] = [], folders: readonly Pick<Folder, "directoryPath">[] = []): Promise<ExecutableCandidate[]> {
  const home = homedir();
  const roots = platform() === "win32" ? [join(process.env.ProgramFiles || "C:\\Program Files", "Steam", "steamapps", "common"), join(process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)", "Steam", "steamapps", "common"), "C:\\GOG Games"] : platform() === "darwin" ? [join(home, "Library/Application Support/Steam/steamapps/common"), "/Applications"] : [join(home, ".local/share/Steam/steamapps/common"), join(home, ".steam/steam/steamapps/common"), join(home, "Games")];
  const found = new Map<string, ExecutableCandidate>();
  for (const root of [...roots, ...folders.map((folder) => folder.directoryPath)]) { try { for (const item of await scanDirectory(root, metadata)) found.set(item.executablePath, item); } catch { /* Optional or unavailable library root. */ } }
  try { for (const item of await scanFlatpakGames()) found.set(item.executablePath, item); } catch { /* Optional or unavailable flatpak. */ }
  return [...found.values()];
}
