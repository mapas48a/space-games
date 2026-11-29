import { afterEach, expect, test } from "bun:test";
import { chmod, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { discoverGames, ImagePreview, Library, scanDirectory } from "./library";

const dirs: string[] = [];
afterEach(async () => { for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true }); });

test("detects Windows PE games without execute permission and skips auxiliary files", async () => {
  const dir = await mkdtemp(join(tmpdir(), "launcher-test-")); dirs.push(dir);
  const gameDir = join(dir, "Geometry Dash", "Geometry Dash"); await mkdir(gameDir, { recursive: true });
  const pe = Buffer.alloc(128); pe.write("MZ"); pe.writeUInt32LE(64, 60); pe.write("PE\0\0", 64);
  const game = join(gameDir, "GeometryDash.exe"); await writeFile(game, pe);
  await writeFile(join(gameDir, "unins000.exe"), pe);
  await writeFile(join(gameDir, "setup.exe"), pe);
  await writeFile(join(gameDir, "fake.exe"), "not a PE");
  await mkdir(join(gameDir, "Resources")); await writeFile(join(gameDir, "Resources", "helper.exe"), pe);
  const candidates = await scanDirectory(dir);
  expect(candidates).toEqual([{ title: "GeometryDash", executablePath: game, coverPath: null }]);
  const library = new Library(join(dir, "store.json"));
  await library.addFolder({ title: "Games", directoryPath: dir });
  expect((await discoverGames([], library.listFolders())).filter((item) => item.executablePath.startsWith(dir))).toEqual(candidates);
  expect((await library.add({ title: "Geometry Dash", executablePath: game })).executablePath).toBe(game);
});

test.if(process.platform === "linux")("launches a Windows game through Wine without changing its permissions", async () => {
  const dir = await mkdtemp(join(tmpdir(), "launcher-test-")); dirs.push(dir);
  const pe = Buffer.alloc(128); pe.write("MZ"); pe.writeUInt32LE(64, 60); pe.write("PE\0\0", 64);
  const game = join(dir, "Game.exe"); await writeFile(game, pe, { mode: 0o644 });
  const wine = join(dir, "wine"); const output = join(dir, "wine-argument");
  await writeFile(wine, `#!/bin/sh\nprintf '%s' "$1" > '${output}'\n`); await chmod(wine, 0o755);
  const script = `import { Library } from ${JSON.stringify(import.meta.resolve("./library"))};
    const library = new Library(${JSON.stringify(join(dir, "store.json"))});
    const entry = await library.add({ title: "Game", executablePath: ${JSON.stringify(game)} });
    await library.launch(entry.id);
    while (library.list()[0]?.isRunning) await Bun.sleep(10);`;
  const child = Bun.spawn([process.execPath, "-e", script], { env: { ...process.env, PATH: `${dir}:${process.env.PATH ?? ""}` }, stderr: "pipe" });
  const error = await new Response(child.stderr).text();
  expect(await child.exited).toBe(0);
  expect(error).toBe("");
  expect(await readFile(output, "utf8")).toBe(game);
});

test("scans, persists and tracks a real process", async () => {
  const dir = await mkdtemp(join(tmpdir(), "launcher-test-")); dirs.push(dir);
  const path = join(dir, "my-game.sh");
  await writeFile(path, "#!/bin/sh\nsleep 1.2\n"); await chmod(path, 0o755);
  await mkdir(join(dir, "nested")); await writeFile(join(dir, "nested", "text.txt"), "text");
  const candidates = await scanDirectory(dir);
  expect(candidates.some((candidate) => candidate.executablePath === path)).toBe(true);
  const store = join(dir, "data", "library.json");
  const library = new Library(store); await library.load();
  const game = await library.add({ title: "My game", executablePath: path });
  await expect(library.add({ title: "Duplicate", executablePath: path })).rejects.toThrow();
  expect((await library.launch(game.id)).isRunning).toBe(true);
  await expect(library.launch(game.id)).rejects.toThrow();
  await expect(library.remove(game.id)).rejects.toThrow();
  await Bun.sleep(1600);
  expect(library.list()[0]?.isRunning).toBe(false);
  expect(library.list()[0]?.playtimeSeconds).toBeGreaterThanOrEqual(1);
  const restored = new Library(store); await restored.load();
  expect(restored.list()[0]?.playtimeSeconds).toBeGreaterThanOrEqual(1);
  expect(await restored.remove(game.id)).toBe(true);
  expect(JSON.parse(await readFile(store, "utf8")).games).toEqual([]);
});

test("folders persist alongside existing games and support editing and removal", async () => {
  const dir = await mkdtemp(join(tmpdir(), "launcher-test-")); dirs.push(dir);
  const store = join(dir, "library.json");
  const executable = join(dir, "game.sh"); await writeFile(executable, "#!/bin/sh\n"); await chmod(executable, 0o755);
  const cover = join(dir, "cover.png"); await writeFile(cover, "image");
  const library = new Library(store);
  const game = await library.add({ title: "Game", executablePath: executable });
  const folder = await library.addFolder({ title: " Folder ", directoryPath: dir, coverPath: cover });
  expect(folder.title).toBe("Folder");
  expect(await library.folderCover(folder.id)).toBe(`data:image/png;base64,${Buffer.from("image").toString("base64")}`);
  await expect(library.addFolder({ title: "Duplicate", directoryPath: dir })).rejects.toThrow();
  await expect(library.addFolder({ title: "Bad", directoryPath: executable })).rejects.toThrow();
  const restored = new Library(store); await restored.load();
  expect(restored.list()).toEqual([game]);
  expect(restored.listFolders()).toEqual([folder]);
  expect((await restored.updateFolder({ ...folder, title: "Renamed", coverPath: null })).title).toBe("Renamed");
  expect(await restored.folderCover(folder.id)).toBeNull();
  expect(await restored.removeFolder(folder.id)).toBe(true);
  expect(await restored.removeFolder(folder.id)).toBe(false);
  const again = new Library(store); await again.load();
  expect(again.listFolders()).toEqual([]);
  expect(again.list()).toEqual([game]);
});

test("previews only selected supported images within the size limit", async () => {
  const dir = await mkdtemp(join(tmpdir(), "launcher-test-")); dirs.push(dir);
  const image = join(dir, "cover.png"); await writeFile(image, "image");
  const other = join(dir, "secret.txt"); await writeFile(other, "secret");
  const large = join(dir, "large.png"); await writeFile(large, Buffer.alloc(10 * 1024 * 1024 + 1));
  const preview = new ImagePreview();
  expect(await preview.preview(image)).toBeNull();
  preview.select(image); preview.select(other); preview.select(large);
  expect(await preview.preview(image)).toBe(`data:image/png;base64,${Buffer.from("image").toString("base64")}`);
  expect(await preview.preview(other)).toBeNull();
  expect(await preview.preview(large)).toBeNull();
});

test("loads legacy libraries and rejects corrupt folders", async () => {
  const dir = await mkdtemp(join(tmpdir(), "launcher-test-")); dirs.push(dir);
  const store = join(dir, "library.json");
  await writeFile(store, JSON.stringify({ version: 1, games: [] }));
  const library = new Library(store); await library.load();
  expect(library.listFolders()).toEqual([]);
  await writeFile(store, JSON.stringify({ version: 1, games: [], folders: [{}] }));
  await expect(new Library(store).load()).rejects.toThrow();
});

test("rejects corrupt library instead of silently overwriting it", async () => {
  const dir = await mkdtemp(join(tmpdir(), "launcher-test-")); dirs.push(dir);
  const store = join(dir, "library.json"); await writeFile(store, '{"version":1,"games":[{}]}');
  await expect(new Library(store).load()).rejects.toThrow();
});
