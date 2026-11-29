/** Credentials stay in memory and are never returned by this client. */
export interface HydraClientOptions {
  baseUrl?: string;
  version: string;
  expiryMarginSeconds?: number;
}

type Token = { accessToken: string; refreshToken: string; expiresAt: number };

export class HydraError extends Error {
  constructor(message: string, readonly status?: number) { super(message); this.name = "HydraError"; }
}

function parseToken(value: unknown, fallback?: string): Token {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new HydraError("Invalid OAuth payload");
  const data = Object.fromEntries(Object.entries(value));
  const refreshToken = data.refreshToken === undefined ? fallback : data.refreshToken;
  if (typeof data.accessToken !== "string" || !data.accessToken.trim() || typeof refreshToken !== "string" || !refreshToken.trim() ||
      typeof data.expiresIn !== "number" || !Number.isFinite(data.expiresIn) || data.expiresIn <= 0) throw new HydraError("Invalid OAuth payload");
  const expiresAt = Date.now() + data.expiresIn * 1000;
  if (!Number.isFinite(expiresAt)) throw new HydraError("Invalid OAuth payload");
  return { accessToken: data.accessToken, refreshToken, expiresAt };
}

export class HydraClient {
  private readonly base: URL;
  private readonly agent: string;
  private readonly marginMs: number;
  private token: Token | undefined;
  private refreshing: Promise<void> | undefined;
  private generation = 0;
  private refreshTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(options: HydraClientOptions) {
    const base = options.baseUrl ?? process.env.MAIN_VITE_API_URL;
    if (!base) throw new HydraError("MAIN_VITE_API_URL is required");
    try { this.base = new URL(base); } catch { throw new HydraError("Invalid Hydra base URL"); }
    if (this.base.username || this.base.password || this.base.search || this.base.hash ||
        (this.base.protocol !== "https:" && !(this.base.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(this.base.hostname)))) throw new HydraError("Hydra base URL must use HTTPS (HTTP is allowed only on loopback)");
    if (!options.version.trim() || /[\r\n]/.test(options.version)) throw new HydraError("Invalid version");
    this.agent = `Hydra Launcher v${options.version}`;
    const margin = options.expiryMarginSeconds ?? 300;
    if (!Number.isFinite(margin) || margin < 0) throw new HydraError("Invalid expiry margin");
    this.marginMs = margin * 1000;
  }

  /** Consume the callback supplied by the caller; does not register a protocol handler. */
  acceptCallback(callback: string): void {
    let url: URL;
    try { url = new URL(callback); } catch { throw new HydraError("Invalid OAuth callback"); }
    if (url.protocol !== "hydralauncher:" || url.hostname !== "auth" || (url.pathname !== "" && url.pathname !== "/") || url.username || url.password || url.port || url.hash || url.searchParams.getAll("payload").length !== 1) throw new HydraError("Invalid OAuth callback");
    // URLSearchParams decodes unescaped '+' as a space; both forms represent base64 '+'.
    const encoded = url.searchParams.get("payload")?.replace(/ /g, "+");
    if (!encoded || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) throw new HydraError("Invalid OAuth payload");
    let payload: unknown;
    try { payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(encoded), c => c.charCodeAt(0)))); } catch { throw new HydraError("Invalid OAuth payload"); }
    const token = parseToken(payload);
    this.generation++;
    this.token = token;
    this.refreshing = undefined;
    this.scheduleRefresh();
  }

  clearToken(): void {
    this.generation++;
    this.token = undefined;
    this.refreshing = undefined;
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    this.refreshTimer = undefined;
  }

  private scheduleRefresh(): void {
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    if (!this.token) return;
    // Avoid tight refresh loops if a server issues a token shorter than the margin.
    const delay = Math.max(1000, Math.min(2_147_483_647, this.token.expiresAt - this.marginMs - Date.now()));
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = undefined;
      if (!this.token) return;
      if (Date.now() < this.token.expiresAt - this.marginMs) { this.scheduleRefresh(); return; }
      // A failed background refresh is retried by the next authenticated request.
      void this.refresh().catch(() => {});
    }, delay);
    this.refreshTimer.unref();
  }

  private async refresh(): Promise<void> {
    if (this.refreshing) return this.refreshing;
    const token = this.token;
    if (!token) throw new HydraError("Authentication required");
    const generation = this.generation;
    const task = (async () => {
      const response = await fetch(new URL("/auth/refresh", this.base), { method: "POST", redirect: "error", headers: { "User-Agent": this.agent, Accept: "application/json", "Content-Type": "application/json" }, body: JSON.stringify({ refreshToken: token.refreshToken }) });
      if (!response.ok) throw new HydraError("OAuth refresh failed", response.status);
      let payload: unknown;
      try { payload = await response.json(); } catch { throw new HydraError("Invalid OAuth payload"); }
      const refreshed = parseToken(payload, token.refreshToken);
      if (generation !== this.generation) throw new HydraError("Authentication changed during refresh");
      this.token = refreshed;
      this.scheduleRefresh();
    })();
    this.refreshing = task;
    try { await task; } finally { if (this.refreshing === task) this.refreshing = undefined; }
  }

  async getProfile(): Promise<unknown> {
    if (!this.token) throw new HydraError("Authentication required");
    if (Date.now() >= this.token.expiresAt - this.marginMs) await this.refresh();
    const token = this.token;
    if (!token || Date.now() >= token.expiresAt) throw new HydraError("Authentication required");
    return this.get(new URL("/profile/me", this.base), { Authorization: `Bearer ${token.accessToken}` });
  }

  getCatalogue(category: string): Promise<unknown> {
    if (!category || category === "." || category === "..") throw new HydraError("Invalid catalogue category");
    return this.get(new URL(`/catalogue/${encodeURIComponent(category)}`, this.base));
  }

  private async get(url: URL, extra: Record<string, string> = {}): Promise<unknown> {
    const response = await fetch(url, { method: "GET", redirect: "error", headers: { "User-Agent": this.agent, Accept: "application/json", ...extra } });
    if (!response.ok) throw new HydraError("Hydra request failed", response.status);
    try { return await response.json(); } catch { throw new HydraError("Invalid Hydra JSON response"); }
  }
}
