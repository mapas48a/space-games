import { expect, test } from "bun:test";
import { chmod, mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scanDirectory } from "./library";

test("matches local metadata and nearby cover by normalized executable name", async () => {
  const dir = await mkdtemp(join(tmpdir(), "launcher-match-"));
  try {
    const path = join(dir, "My-Game.sh");
    await writeFile(path, "#!/bin/sh\nexit 0\n"); await chmod(path, 0o755);
    const cover = join(dir, "my_game.png"); await writeFile(cover, "cover");
    const saved = { title: "A saved title", executablePath: "/old/my_game.exe", coverPath: "/old/cover.png" };
    const [result] = await scanDirectory(dir, [saved]);
    expect(result).toEqual({ title: "A saved title", executablePath: path, coverPath: cover });
    const other = join(dir, "other"); await mkdir(other);
    const path2 = join(other, "my_game.sh"); await writeFile(path2, "#!/bin/sh\n"); await chmod(path2, 0o755);
    const results = await scanDirectory(other, [saved]);
    expect(results[0]?.coverPath).toBe(saved.coverPath);
    const ambiguous = await scanDirectory(other, [saved, { ...saved, title: "Different" }]);
    expect(ambiguous[0]?.title).toBe("my game");
    expect(ambiguous[0]?.coverPath).toBeNull();
  } finally { await rm(dir, { recursive: true, force: true }); }
});
