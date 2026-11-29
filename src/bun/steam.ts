/** Public Steam Store lookup; no credentials or game execution required. */
export type SteamGame = { title: string; summary: string | null; coverUrl: string | null };

type Candidate = { id: number; name: string };
const CACHE_TTL_MS = 30 * 60_000;
const CACHE_LIMIT = 500;
const TIMEOUT_MS = 5000;

function object(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : null;
}

// Case and whitespace are harmless differences; punctuation, editions and subtitles are not.
function key(title: string): string {
  return title.normalize("NFKC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("en-US");
}

export function createSteamLookup(fetcher: (url: URL, init: RequestInit) => Promise<Response> = fetch): (title: string) => Promise<SteamGame | null> {
  const cache = new Map<string, { expires: number; value: SteamGame | null }>();
  const pending = new Map<string, Promise<SteamGame | null>>();
  async function json(url: URL): Promise<unknown> {
    const response = await fetcher(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`Steam HTTP ${response.status}`);
    return response.json();
  }
  async function lookup(title: string, normalized: string): Promise<SteamGame | null> {
    const search = new URL("https://store.steampowered.com/api/storesearch/");
    search.search = new URLSearchParams({ term: title, l: "english", cc: "us" }).toString();
    const result = object(await json(search));
    if (!result || !Array.isArray(result.items)) throw new Error("Invalid Steam search response");
    const candidates: Candidate[] = [];
    for (const item of result.items) {
      const entry = object(item);
      const platforms = object(entry?.platforms);
      if (entry?.type === "app" && typeof entry.name === "string" && key(entry.name) === normalized &&
          typeof entry.id === "number" && Number.isSafeInteger(entry.id) && entry.id > 0 && platforms?.windows === true) {
        candidates.push({ id: entry.id, name: entry.name });
      }
    }
    if (candidates.length !== 1) return null;
    const candidate = candidates[0];
    const details = new URL("https://store.steampowered.com/api/appdetails");
    details.search = new URLSearchParams({ appids: String(candidate.id), l: "english", cc: "us", filters: "basic" }).toString();
    const payload = object(await json(details));
    const resultEntry = object(payload?.[String(candidate.id)]);
    const data = object(resultEntry?.data);
    if (resultEntry?.success !== true || !data) throw new Error("Invalid Steam details response");
    if (data.type !== "game" || data.steam_appid !== candidate.id || typeof data.name !== "string" || key(data.name) !== normalized) return null;
    const cover = typeof data.header_image === "string" ? data.header_image : null;
    let coverUrl: string | null = null;
    if (cover) {
      try {
        const url = new URL(cover);
        if (url.protocol === "https:" && ["shared.akamai.steamstatic.com", "cdn.akamai.steamstatic.com", "cdn.cloudflare.steamstatic.com"].includes(url.hostname)) coverUrl = url.href;
      } catch { /* Ignore malformed image URLs. */ }
    }
    return { title: data.name, summary: typeof data.short_description === "string" ? data.short_description : null, coverUrl };
  }
  return async (title: string): Promise<SteamGame | null> => {
    const normalized = key(title);
    if (!normalized || normalized.length > 200) return null;
    const hit = cache.get(normalized);
    if (hit && hit.expires > Date.now()) return hit.value;
    cache.delete(normalized);
    const existing = pending.get(normalized);
    if (existing) return existing;
    const task = (async () => {
      try {
        const value = await lookup(title.trim(), normalized);
        if (cache.size >= CACHE_LIMIT) {
          const oldest = cache.keys().next().value;
          if (oldest !== undefined) cache.delete(oldest);
        }
        cache.set(normalized, { expires: Date.now() + CACHE_TTL_MS, value });
        return value;
      } catch { return null; } // Network failures are not cached, so later calls can retry.
    })();
    pending.set(normalized, task);
    try { return await task; } finally { pending.delete(normalized); }
  };
}

export const searchSteamGame = createSteamLookup();
