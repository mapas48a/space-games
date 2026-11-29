import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProfilesDatabase } from "./profiles";

test("ProfilesDatabase creates default profile and manages active profile", () => {
  const db = new ProfilesDatabase(":memory:");
  const profiles = db.listProfiles();
  expect(profiles.length).toBeGreaterThanOrEqual(1);

  const active = db.getActiveProfile();
  expect(active).not.toBeNull();
  expect(active?.name).toBe("Jugador 1");

  // Create new profile
  const alex = db.createProfile("Alex", "/path/to/avatar.png");
  expect(alex.name).toBe("Alex");
  expect(alex.avatarPath).toBe("/path/to/avatar.png");

  // Switch active profile
  const switched = db.setActiveProfile(alex.id);
  expect(switched.id).toBe(alex.id);
  expect(db.getActiveProfile()?.id).toBe(alex.id);

  db.close();
});

test("ProfilesDatabase tracks playtime per profile and game leaderboard", () => {
  const db = new ProfilesDatabase(":memory:");
  const p1 = db.createProfile("Jugador Alfa");
  const p2 = db.createProfile("Jugador Beta");
  const gameId = "game-123";

  // Record playtime for both players
  db.recordPlaytime(p1.id, gameId, 3600); // 1 hour
  db.recordPlaytime(p2.id, gameId, 7200); // 2 hours
  db.recordPlaytime(p1.id, gameId, 1800); // additional 30 mins -> 5400s

  const leaderboard = db.getGameLeaderboard(gameId);
  expect(leaderboard).toHaveLength(2);

  // Beta should be #1 (7200s), Alfa #2 (5400s)
  expect(leaderboard[0].profileName).toBe("Jugador Beta");
  expect(leaderboard[0].playtimeSeconds).toBe(7200);

  expect(leaderboard[1].profileName).toBe("Jugador Alfa");
  expect(leaderboard[1].playtimeSeconds).toBe(5400);

  db.close();
});

test("ProfilesDatabase stores and validates per-profile hero background", () => {
  const db = new ProfilesDatabase(":memory:");
  const profile = db.createProfile("Alex");
  expect(profile.backgroundPath).toBeNull();
  expect(profile.backgroundColor).toBeNull();

  const updated = db.updateProfileBackground(profile.id, "/images/hero.png", "#2f6f4f");
  expect(updated.backgroundPath).toBe("/images/hero.png");
  expect(updated.backgroundColor).toBe("#2f6f4f");
  db.setActiveProfile(profile.id);
  expect(db.getActiveProfile()?.backgroundPath).toBe("/images/hero.png");

  const invalid = db.updateProfileBackground(profile.id, "   ", "not-a-color");
  expect(invalid.backgroundPath).toBeNull();
  expect(invalid.backgroundColor).toBeNull();

  expect(() => db.updateProfileBackground("missing", null, null)).toThrow("Perfil no encontrado");
  db.close();
});

test("ProfilesDatabase migrates an existing database without background columns", () => {
  const directory = mkdtempSync(join(tmpdir(), "launcher-profiles-"));
  const path = join(directory, "profiles.db");
  const legacy = new Database(path);
  legacy.run(`
    CREATE TABLE profiles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      avatarPath TEXT,
      createdAt TEXT NOT NULL
    );
  `);
  legacy.run("INSERT INTO profiles (id, name, avatarPath, createdAt) VALUES (?, ?, ?, ?)", ["legacy", "Legado", null, "2026-01-01T00:00:00.000Z"]);
  legacy.close();

  const db = new ProfilesDatabase(path);
  const profile = db.listProfiles().find((item) => item.id === "legacy");
  expect(profile?.backgroundPath).toBeNull();
  expect(profile?.backgroundColor).toBeNull();
  db.close();
  rmSync(directory, { recursive: true, force: true });
});

test("ProfilesDatabase deleting active profile falls back to remaining profile", () => {
  const db = new ProfilesDatabase(":memory:");
  const p1 = db.createProfile("User 1");
  const p2 = db.createProfile("User 2");

  db.setActiveProfile(p2.id);
  expect(db.getActiveProfile()?.id).toBe(p2.id);

  db.deleteProfile(p2.id);
  expect(db.listProfiles().some((p) => p.id === p2.id)).toBe(false);
  expect(db.getActiveProfile()?.id).toBe(p1.id);

  db.close();
});
