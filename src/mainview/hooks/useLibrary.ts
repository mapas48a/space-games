import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Game } from "../../shared/rpc";
import { rpc } from "../rpc";
import { message } from "../utils";

export function useLibrary() {
  const [games, setGames] = useState<Game[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [launching, setLaunching] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState("");
  const syncTask = useRef<Promise<void> | null>(null);
  const removalTask = useRef<Promise<void> | null>(null);
  const revision = useRef(0);
  const refresh = useCallback(async () => {
    const current = ++revision.current;
    try { const items = await rpc.request.listGames({}); if (current === revision.current) { setGames(items); setError(""); } }
    catch (cause) { if (current === revision.current) setError(message(cause)); } finally { setLoading(false); }
  }, []);
  const sync = useCallback((): Promise<void> => {
    if (syncTask.current) return syncTask.current;
    if (removalTask.current) return removalTask.current.then(() => sync());
    setSyncing(true);
    const task = (async () => {
      try {
        const result = await rpc.request.syncFolders({});
        setSyncError(result.folders.filter(folder => folder.error).map(folder => `${folder.path}: ${folder.error}`).join("; "));
      } catch (cause) { setSyncError(message(cause)); }
      try {
        await rpc.request.syncFlatpak({});
      } catch { /* Flatpak sync is non-blocking */ }
      finally { await refresh(); setSyncing(false); }
    })();
    syncTask.current = task;
    void task.finally(() => { syncTask.current = null; });
    return task;
  }, [refresh]);
  const syncAddedFolder = useCallback(async () => {
    if (syncTask.current) await syncTask.current;
    await sync();
  }, [sync]);
  useEffect(() => { void sync(); const timer = window.setInterval(() => void refresh(), 10000); return () => window.clearInterval(timer); }, [refresh, sync]);
  useEffect(() => {
    const handleGameStatus = (event: Event) => {
      const detail = (event as CustomEvent<{ gameId: string; isRunning: boolean; playtimeSeconds: number; pid?: number }>).detail;
      if (!detail) return;
      setGames(items => items.map(item => item.id === detail.gameId ? { ...item, isRunning: detail.isRunning, playtimeSeconds: detail.playtimeSeconds } : item));
    };
    window.addEventListener("launcher:game-status", handleGameStatus);
    return () => window.removeEventListener("launcher:game-status", handleGameStatus);
  }, []);
  const filtered = useMemo(() => games.filter(game => game.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())), [games, query]);
  const selected = games.find(game => game.id === selectedId) ?? null;
  const add = () => window.dispatchEvent(new Event("launcher:add"));
  async function launch(game: Game) { setLaunching(true); try { const updated = await rpc.request.launchGame({ id: game.id }); setGames(items => items.map(item => item.id === updated.id ? updated : item)); setError(""); } catch (cause) { setError(message(cause)); } finally { setLaunching(false); } }
  async function remove(game: Game) {
    if (!window.confirm(`¿Quitar ${game.title} de tu biblioteca? No se eliminan sus archivos. Si está en una carpeta guardada, volverá a importarse al sincronizar.`)) return false;
    let removed = false;
    const previous = removalTask.current;
    const task = (async () => {
      try { if (previous) await previous; if (syncTask.current) await syncTask.current; await rpc.request.removeGame({ id: game.id }); ++revision.current; setGames(items => items.filter(item => item.id !== game.id)); setSelectedId(null); removed = true; }
      catch (cause) { setError(message(cause)); }
    })();
    removalTask.current = task;
    await task;
    if (removalTask.current === task) removalTask.current = null;
    return removed;
  }
  return { games, setGames, selectedId, setSelectedId, query, setQuery, error, syncError, syncing, loading, launching, refresh, sync, syncAddedFolder, filtered, selected, add, launch, remove };
}
