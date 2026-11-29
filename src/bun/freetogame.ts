/** FreeToGame's public PC catalog requires no credentials. */
type FreeGame = { title: string; summary: string | null; coverUrl: string | null };
const TTL_MS = 30 * 60_000;

// Preserve punctuation and subtitles to avoid confusing distinct editions.
function key(title: string): string {
  return title.normalize("NFKC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("en-US");
}

function coverUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "www.freetogame.com" && !url.username && !url.password && !url.port
      ? url.href : null;
  } catch { return null; }
}

export function createFreeToGameLookup(fetcher: (url: string, init: RequestInit) => Promise<Response> = fetch): (title: string) => Promise<FreeGame | null> {
  let cache: { expires: number; games: Map<string, FreeGame | null> } | null = null;
  let pending: Promise<Map<string, FreeGame | null> | null> | null = null;
  async function catalog(): Promise<Map<string, FreeGame | null> | null> {
    if (cache && cache.expires > Date.now()) return cache.games;
    if (pending) return pending;
    pending = (async () => {
      try {
        const response = await fetcher("https://www.freetogame.com/api/games?platform=windows", { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000) });
        if (!response.ok) throw new Error("FreeToGame unavailable");
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw new Error("Invalid FreeToGame response");
        const games = new Map<string, FreeGame | null>();
        for (const item of data) {
          if (typeof item !== "object" || item === null || Array.isArray(item) || typeof item.title !== "string") continue;
          const normalized = key(item.title);
          if (!normalized) continue;
          // Duplicate normalized names are ambiguous, even if their metadata agrees.
          if (games.has(normalized)) { games.set(normalized, null); continue; }
          games.set(normalized, { title: item.title, summary: typeof item.short_description === "string" ? item.short_description : null, coverUrl: coverUrl(item.thumbnail) });
        }
        cache = { games, expires: Date.now() + TTL_MS };
        return games;
      } catch { return null; } // Failures are not cached; the next request can retry.
    })();
    try { return await pending; } finally { pending = null; }
  }
  return async (title) => {
    if (typeof title !== "string" || title.length > 200) return null;
    const normalized = key(title);
    if (!normalized) return null;
    return (await catalog())?.get(normalized) ?? null;
  };
}

export const searchFreeToGame = createFreeToGameLookup();
