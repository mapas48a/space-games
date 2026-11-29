import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { homedir, platform, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Profile, ProfileLeaderboardEntry } from "../shared/rpc";

const profileColumns = "id, name, avatarPath, createdAt, backgroundPath, backgroundColor";

export function defaultProfilesDbPath(): string {
  const base =
    platform() === "win32"
      ? process.env.APPDATA || join(homedir(), "AppData", "Roaming")
      : platform() === "darwin"
      ? join(homedir(), "Library", "Application Support")
      : process.env.XDG_DATA_HOME || join(homedir(), ".local", "share");
  return join(base, "launcher-games", "profiles.db");
}

export class ProfilesDatabase {
  private db: Database;

  constructor(dbPath: string = defaultProfilesDbPath()) {
    if (dbPath !== ":memory:") {
      try {
        mkdirSync(dirname(dbPath), { recursive: true });
        this.db = new Database(dbPath);
      } catch {
        const fallback = join(tmpdir(), "launcher-games", "profiles.db");
        mkdirSync(dirname(fallback), { recursive: true });
        this.db = new Database(fallback);
      }
    } else {
      this.db = new Database(":memory:");
    }
    this.init();
  }

  private init(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        avatarPath TEXT,
        createdAt TEXT NOT NULL,
        backgroundPath TEXT,
        backgroundColor TEXT
      );
    `);
    const columns = this.db.query("PRAGMA table_info(profiles)").all() as { name: string }[];
    if (!columns.some((column) => column.name === "backgroundPath")) {
      this.db.run("ALTER TABLE profiles ADD COLUMN backgroundPath TEXT");
    }
    if (!columns.some((column) => column.name === "backgroundColor")) {
      this.db.run("ALTER TABLE profiles ADD COLUMN backgroundColor TEXT");
    }
    this.db.run(`
      CREATE TABLE IF NOT EXISTS active_profile (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        profileId TEXT NOT NULL,
        FOREIGN KEY (profileId) REFERENCES profiles(id) ON DELETE CASCADE
      );
    `);
    this.db.run(`
      CREATE TABLE IF NOT EXISTS profile_game_playtime (
        profileId TEXT NOT NULL,
        gameId TEXT NOT NULL,
        playtimeSeconds INTEGER NOT NULL DEFAULT 0,
        lastPlayedAt TEXT,
        PRIMARY KEY (profileId, gameId),
        FOREIGN KEY (profileId) REFERENCES profiles(id) ON DELETE CASCADE
      );
    `);

    // Ensure at least one default profile exists
    const countRow = this.db.query("SELECT COUNT(*) as c FROM profiles").get() as { c: number } | null;
    if (!countRow || countRow.c === 0) {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      this.db.run(
        "INSERT INTO profiles (id, name, avatarPath, createdAt) VALUES (?, ?, ?, ?)",
        [id, "Jugador 1", null, now]
      );
      this.db.run(
        "INSERT OR REPLACE INTO active_profile (id, profileId) VALUES (1, ?)",
        [id]
      );
    }
  }

  listProfiles(): Profile[] {
    return this.db.query(`SELECT ${profileColumns} FROM profiles ORDER BY createdAt ASC`).all() as Profile[];
  }

  getActiveProfile(): Profile | null {
    const row = this.db.query(`
      SELECT p.id, p.name, p.avatarPath, p.createdAt, p.backgroundPath, p.backgroundColor
      FROM profiles p
      INNER JOIN active_profile a ON a.profileId = p.id
      WHERE a.id = 1
    `).get() as Profile | null;

    if (row) return row;
    const first = this.db.query(`SELECT ${profileColumns} FROM profiles LIMIT 1`).get() as Profile | null;
    if (first) {
      this.setActiveProfile(first.id);
      return first;
    }
    return null;
  }

  setActiveProfile(id: string): Profile {
    const profile = this.db.query(`SELECT ${profileColumns} FROM profiles WHERE id = ?`).get(id) as Profile | null;
    if (!profile) throw new Error("Perfil no encontrado");
    this.db.run("INSERT OR REPLACE INTO active_profile (id, profileId) VALUES (1, ?)", [id]);
    return profile;
  }

  createProfile(name: string, avatarPath?: string | null): Profile {
    const trimmed = name.trim();
    if (!trimmed) throw new Error("El nombre de perfil es requerido");
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db.run(
      "INSERT INTO profiles (id, name, avatarPath, createdAt) VALUES (?, ?, ?, ?)",
      [id, trimmed, avatarPath || null, now]
    );
    const profile: Profile = { id, name: trimmed, avatarPath: avatarPath || null, createdAt: now, backgroundPath: null, backgroundColor: null };
    const count = this.db.query("SELECT COUNT(*) as c FROM profiles").get() as { c: number };
    if (count.c === 1) {
      this.setActiveProfile(id);
    }
    return profile;
  }

  updateProfileBackground(id: string, backgroundPath: string | null, backgroundColor: string | null): Profile {
    const color = backgroundColor && /^#[0-9a-fA-F]{6}$/.test(backgroundColor) ? backgroundColor : null;
    const path = backgroundPath?.trim() ? backgroundPath.trim() : null;
    const existing = this.db.query("SELECT id FROM profiles WHERE id = ?").get(id);
    if (!existing) throw new Error("Perfil no encontrado");
    this.db.run("UPDATE profiles SET backgroundPath = ?, backgroundColor = ? WHERE id = ?", [path, color, id]);
    const updated = this.getProfile(id);
    if (!updated) throw new Error("Perfil no encontrado");
    return updated;
  }

  private getProfile(id: string): Profile | null {
    return this.db.query(`SELECT ${profileColumns} FROM profiles WHERE id = ?`).get(id) as Profile | null;
  }

  deleteProfile(id: string): boolean {
    const active = this.getActiveProfile();
    this.db.run("DELETE FROM profiles WHERE id = ?", [id]);
    if (active?.id === id) {
      const remaining = this.db.query("SELECT id FROM profiles ORDER BY rowid DESC LIMIT 1").get() as { id: string } | null;
      if (remaining) {
        this.setActiveProfile(remaining.id);
      } else {
        this.createProfile("Jugador 1");
      }
    }
    return true;
  }

  recordPlaytime(profileId: string, gameId: string, seconds: number, playedAt?: string): void {
    if (seconds <= 0) return;
    const now = playedAt || new Date().toISOString();
    this.db.run(`
      INSERT INTO profile_game_playtime (profileId, gameId, playtimeSeconds, lastPlayedAt)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(profileId, gameId) DO UPDATE SET
        playtimeSeconds = playtimeSeconds + excluded.playtimeSeconds,
        lastPlayedAt = excluded.lastPlayedAt
    `, [profileId, gameId, seconds, now]);
  }

  getGameLeaderboard(gameId: string): ProfileLeaderboardEntry[] {
    return this.db.query(`
      SELECT p.id as profileId, p.name as profileName, p.avatarPath,
             pg.playtimeSeconds, pg.lastPlayedAt
      FROM profile_game_playtime pg
      INNER JOIN profiles p ON p.id = pg.profileId
      WHERE pg.gameId = ? AND pg.playtimeSeconds > 0
      ORDER BY pg.playtimeSeconds DESC
    `).all(gameId) as ProfileLeaderboardEntry[];
  }

  close(): void {
    this.db.close();
  }
}
