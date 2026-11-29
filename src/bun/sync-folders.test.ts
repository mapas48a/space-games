import { afterEach, expect, test } from "bun:test";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Library } from "./library";

const dirs: string[] = [];
afterEach(async () => { for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true }); });

test("sync imports once across overlapping folders and preserves existing metadata", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sync-folders-")); dirs.push(dir);
  const nested = join(dir, "nested"); await mkdir(nested);
  const existingPath = join(nested, "existing.sh");
  const newPath = join(nested, "new.sh");
  const cover = join(nested, "new.png");
  for (const path of [existingPath, newPath]) { await writeFile(path, "#!/bin/sh\n"); await chmod(path, 0o755); }
  await writeFile(cover, "image");
  const store = join(dir, "store.json");
  const library = new Library(store);
  const original = await library.add({ title: "Custom title", executablePath: existingPath });
  const root = await library.addFolder({ title: "Root", directoryPath: dir });
  const child = await library.addFolder({ title: "Child", directoryPath: nested });
  const [first, second] = await Promise.all([library.syncFolders(), library.syncFolders()]);
  expect(first.folders).toEqual([{ folderId: root.id, path: dir, imported: 1, error: null }, { folderId: child.id, path: nested, imported: 0, error: null }]);
  expect(second.folders.map((folder) => folder.imported)).toEqual([0, 0]);
  expect(first.games.find((game) => game.id === original.id)).toEqual(original);
  expect(first.games.find((game) => game.executablePath === newPath)?.coverPath).toBe(cover);
  const restored = new Library(store); await restored.load();
  expect(restored.list()).toEqual(first.games);
  await rm(newPath);
  expect((await restored.syncFolders()).games).toEqual(first.games);
});

test("reports an unavailable folder without blocking other folders", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sync-folders-")); dirs.push(dir);
  const missing = join(dir, "missing"); const good = join(dir, "good");
  await mkdir(missing); await mkdir(good);
  const path = join(good, "game.sh"); await writeFile(path, "#!/bin/sh\n"); await chmod(path, 0o755);
  const library = new Library(join(dir, "store.json"));
  const unavailable = await library.addFolder({ title: "Missing", directoryPath: missing });
  const available = await library.addFolder({ title: "Good", directoryPath: good });
  await rm(missing, { recursive: true });
  const result = await library.syncFolders();
  expect(result.folders[0]?.folderId).toBe(unavailable.id);
  expect(result.folders[0]?.error).toBeTruthy();
  expect(result.folders[1]).toEqual({ folderId: available.id, path: good, imported: 1, error: null });
  expect(result.games.map((game) => game.executablePath)).toEqual([path]);
});
