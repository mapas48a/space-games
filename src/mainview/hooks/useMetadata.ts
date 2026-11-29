import { useEffect, useState } from "react";
import type { Game } from "../../shared/rpc";
import { rpc } from "../rpc";

type Metadata = NonNullable<Awaited<ReturnType<typeof rpc.request.lookupIgdb>>>;
export type MetadataState =
  | { status: "loading" }
  | { status: "available"; data: Metadata }
  | { status: "unavailable" };

type MetadataByPath = Record<string, MetadataState>;

export function useMetadata(games: Game[]) {
  const [entries, setEntries] = useState<MetadataByPath>({});
  const [retry, setRetry] = useState(0);
  // The library refreshes periodically; only restart when executable paths change.
  const paths = JSON.stringify(games.map(game => game.executablePath).sort());

  useEffect(() => {
    let active = true;
    const executablePaths: string[] = JSON.parse(paths);
    async function load() {
      for (const executablePath of executablePaths) {
        if (!active) return;
        setEntries(current => ({ ...current, [executablePath]: { status: "loading" } }));
        try {
          const data = await rpc.request.lookupIgdb({ executablePath });
          if (active) setEntries(current => ({ ...current, [executablePath]: data ? { status: "available", data } : { status: "unavailable" } }));
        } catch {
          if (active) setEntries(current => ({ ...current, [executablePath]: { status: "unavailable" } }));
        }
      }
    }
    void load();
    return () => { active = false; };
  }, [paths, retry]);

  return { entries, retry: () => setRetry(value => value + 1) };
}
