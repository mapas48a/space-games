import { basename, extname } from "node:path";

export type GameMetadata = { title: string; summary: string | null; coverUrl: string | null };
type Options = { clientId?: string; clientSecret?: string; tokenUrl?: string; gamesUrl?: string; fetch?: typeof fetch };

// Only the executable filename leaves the machine, never its directory.
export function executableTitle(path: string): string {
  if (typeof path !== "string" || path.length > 4096) return "";
  const name = basename(path.replace(/\\/g, "/"));
  const ext = extname(name).toLowerCase();
  const knownExts = [".exe", ".sh", ".appimage", ".bin", ".cmd", ".bat", ".com"];
  let base: string;
  if (knownExts.includes(ext)) {
    base = basename(name, ext);
  } else if (name.includes(".")) {
    const parts = name.split(".");
    base = parts[parts.length - 1];
  } else {
    base = name;
  }
  return base.replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2").replace(/[_\-.]+/g, " ").trim().slice(0, 200);
}
export function normalizeTitle(title: string): string {
  return title.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}
const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

export class IgdbClient {
  private token: { value: string; expires: number } | null = null;
  private tokenRequest: Promise<string> | null = null;
  private cache = new Map<string, { value: GameMetadata | null; expires: number }>();
  private pending = new Map<string, Promise<GameMetadata | null>>();
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly tokenUrl: string;
  private readonly gamesUrl: string;
  private readonly fetcher: typeof fetch;
  constructor(options: Options = {}) {
    this.clientId = options.clientId ?? process.env.TWITCH_CLIENT_ID ?? "";
    this.clientSecret = options.clientSecret ?? process.env.TWITCH_CLIENT_SECRET ?? "";
    this.tokenUrl = options.tokenUrl ?? "https://id.twitch.tv/oauth2/token";
    this.gamesUrl = options.gamesUrl ?? "https://api.igdb.com/v4/games";
    this.fetcher = options.fetch ?? fetch;
  }
  private async getToken(): Promise<string> {
    if (this.token && this.token.expires > Date.now()) return this.token.value;
    if (this.tokenRequest) return this.tokenRequest;
    this.tokenRequest = (async () => {
      const response = await this.fetcher(this.tokenUrl, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: this.clientId, client_secret: this.clientSecret, grant_type: "client_credentials" }), signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error("OAuth unavailable");
      const body: unknown = await response.json();
      if (!record(body) || typeof body.access_token !== "string" || !body.access_token || typeof body.expires_in !== "number" || !Number.isFinite(body.expires_in) || body.expires_in <= 0) throw new Error("Invalid OAuth response");
      this.token = { value: body.access_token, expires: Date.now() + Math.max(0, body.expires_in * 1000 - 60_000) };
      return body.access_token;
    })();
    try { return await this.tokenRequest; } finally { this.tokenRequest = null; }
  }
  async lookup(executablePath: string): Promise<GameMetadata | null> {
    if (!this.clientId || !this.clientSecret) return null;
    const title = executableTitle(executablePath);
    const key = normalizeTitle(title);
    if (key.length < 3) return null;
    const cached = this.cache.get(key);
    if (cached && cached.expires > Date.now()) return cached.value;
    const existing = this.pending.get(key);
    if (existing) return existing;
    const request = this.search(title, key);
    this.pending.set(key, request);
    try { return await request; } finally { this.pending.delete(key); }
  }
  private async search(title: string, key: string): Promise<GameMetadata | null> {
    try {
      const token = await this.getToken();
      // JSON string escaping prevents executable names from injecting IGDB query syntax.
      const response = await this.fetcher(this.gamesUrl, { method: "POST", headers: { "Client-ID": this.clientId, Authorization: `Bearer ${token}`, "Content-Type": "text/plain" }, body: `search ${JSON.stringify(title)}; fields name,summary,cover.image_id; limit 50;`, signal: AbortSignal.timeout(5000) });
      if (response.status === 401) this.token = null;
      if (!response.ok) throw new Error("IGDB unavailable");
      const data: unknown = await response.json();
      if (!Array.isArray(data)) throw new Error("Invalid IGDB response");
      const matches = data.filter((entry: unknown) => record(entry) && typeof entry.name === "string" && normalizeTitle(entry.name) === key);
      let value: GameMetadata | null = null;
      if (matches.length === 1) {
        const match: unknown = matches[0];
        if (record(match) && typeof match.name === "string") {
          const imageId = record(match.cover) && typeof match.cover.image_id === "string" && /^[a-zA-Z0-9_-]+$/.test(match.cover.image_id) ? match.cover.image_id : null;
          value = { title: match.name, summary: typeof match.summary === "string" ? match.summary : null, coverUrl: imageId ? `https://images.igdb.com/igdb/image/upload/t_cover_big/${imageId}.jpg` : null };
        }
      }
      if (this.cache.size >= 500) this.cache.delete(this.cache.keys().next().value ?? "");
      this.cache.set(key, { value, expires: Date.now() + (value ? 24 * 60 * 60_000 : 10 * 60_000) });
      return value;
    } catch { return null; }
  }
}
