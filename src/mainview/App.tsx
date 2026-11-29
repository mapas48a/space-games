import { useEffect, useState } from "react";
import { Gamepad2, LayoutGrid, List, LoaderCircle, Plus, Search } from "lucide-react";
import { Link, matchPath, useLocation, useNavigate } from "react-router-dom";
import { AddDialog } from "./components/AddDialog";
import { DiscoverDialog } from "./components/DiscoverDialog";
import { FolderList } from "./components/FolderList";
import { GameDetails } from "./components/GameDetails";
import { GameList } from "./components/GameList";
import { ProfileHero } from "./components/ProfileHero";
import { ProfilePanel } from "./components/ProfilePanel";
import { Sidebar } from "./components/Sidebar";
import { useFolders } from "./hooks/useFolders";
import { useLibrary } from "./hooks/useLibrary";
import { useMetadata } from "./hooks/useMetadata";
import { useProfiles } from "./hooks/useProfiles";
import { isWithinFolder } from "./utils";

function App() {
  const { games, setGames, query, setQuery, error, syncError, syncing, loading, launching, refresh, sync, syncAddedFolder, launch, remove } = useLibrary();
  const folders = useFolders();
  const profiles = useProfiles();
  const metadata = useMetadata(games);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [showProfiles, setShowProfiles] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const folderId = matchPath("/folders/:id", location.pathname)?.params.id;
  const gameId = matchPath("/games/:id", location.pathname)?.params.id;
  const folder = folders.folders.find(item => item.id === folderId);
  const game = games.find(item => item.id === gameId);
  const from = typeof location.state?.from === "string" && (location.state.from === "/" || matchPath("/folders/:id", location.state.from)) ? location.state.from : "/";
  const visible = games.filter(item => (!folderId || (folder && isWithinFolder(folder.directoryPath, item.executablePath))) && item.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const addFolder = () => window.dispatchEvent(new Event("launcher:add-folder"));
  useEffect(() => { document.title = `${game?.title ?? folder?.title ?? "Biblioteca"} | SPACE GAME`; }, [game?.title, folder?.title]);

  return <div className="flex h-dvh"><Sidebar games={games} selectedId={gameId ?? null} onAdd={addFolder} activeProfile={profiles.activeProfile} avatar={profiles.avatar} onOpenProfiles={() => setShowProfiles(true)} /><main className="min-w-0 flex-1 overflow-y-auto overscroll-contain">
    {gameId ? game ? <><GameDetails game={game} backLabel={from === "/" ? "Volver a la biblioteca" : "Volver a la carpeta"} metadata={metadata.entries[game.executablePath]} launching={launching} onBack={() => navigate(from)} onLaunch={item => void launch(item)} onRemove={item => void remove(item).then(removed => { if (removed) navigate(from, { replace: true }); })} onRetryMetadata={metadata.retry} />{error && <div className="mx-9 mb-5 rounded-md border border-[#777] bg-[#303030] p-3 text-sm" role="alert">{error}</div>}</> : <div className="p-9"><h1 className="text-2xl font-semibold">{loading ? "Cargando juego…" : "Juego no encontrado"}</h1><Link className="mt-4 inline-block underline" to="/">Volver a la biblioteca</Link></div> : <div className="mx-auto w-full max-w-[1600px] px-9 py-[34px] max-[700px]:px-5 max-[480px]:px-[14px]">
      {!folderId && profiles.activeProfile && <div className="mb-8"><ProfileHero profile={profiles.activeProfile} avatar={profiles.avatar} background={profiles.background} gameCount={games.length} onEdit={() => setShowProfiles(true)} /></div>}
      <div className="flex items-start justify-between gap-5 max-[700px]:flex-col"><div>{folderId && <Link to="/" className="mb-3 inline-block text-sm text-[#ccc] underline">Volver a la biblioteca</Link>}<h1 className="text-[28px] leading-tight font-semibold">{folderId ? folder?.title ?? "Carpeta" : "Biblioteca"}</h1><p className="mt-2 text-[13px] text-[#aaa]">{folderId ? folder?.directoryPath ?? "Carpeta no encontrada." : "Todos tus juegos en un solo lugar."}</p></div><div className="flex flex-wrap gap-2"><button className="inline-flex min-h-[38px] items-center gap-2 rounded border border-[#555] bg-[#292929] px-4 text-sm hover:bg-[#383838]" onClick={() => window.dispatchEvent(new Event("launcher:discover"))}><Search size={17} aria-hidden="true" /> Buscar juegos</button><button className="inline-flex min-h-[38px] items-center gap-2 rounded bg-[#f2f2f2] px-4 text-sm font-semibold text-[#171717] hover:bg-[#ccc]" onClick={addFolder}><Plus size={18} aria-hidden="true" /> Agregar carpeta</button></div></div>
      {error && <div className="mt-5 rounded border border-[#777] bg-[#303030] p-3 text-sm" role="alert">{error} <button className="underline" onClick={() => void refresh()}>Reintentar</button></div>}
      {syncError && <div className="mt-5 rounded border border-[#777] bg-[#303030] p-3 text-sm" role="alert">No se pudieron sincronizar algunas carpetas: {syncError} <button className="underline" disabled={syncing} onClick={() => void sync()}>Reintentar</button></div>}
      <div className="mt-4 text-xs text-[#aaa]"><button className="underline disabled:opacity-50" disabled={syncing} onClick={() => void sync()}>{syncing ? "Sincronizando carpetas…" : "Sincronizar carpetas"}</button></div>
      <div className="mt-11 mb-5 flex flex-wrap items-end justify-between gap-4"><div><h2 className="text-[17px] font-semibold">{folderId ? "Juegos de la carpeta" : "Todos los juegos"} <span className="text-xs text-[#aaa]">{visible.length}</span></h2><p className="mt-1 text-xs text-[#aaa]">Tu colección personal</p></div><div className="flex flex-wrap items-center gap-2"><div className="flex items-center gap-2 rounded border border-[#555] bg-[#222] px-3 focus-within:outline-1 focus-within:outline-offset-1 focus-within:outline-white/40"><Search size={18} aria-hidden="true" /><input className="h-[38px] border-0 bg-transparent text-sm text-white outline-0" type="search" aria-label="Buscar juegos" placeholder="Buscar en tu biblioteca" value={query} onChange={event => setQuery(event.target.value)} /></div><div className="flex gap-1" role="group" aria-label="Vista de juegos"><button type="button" aria-label="Vista de matriz" aria-pressed={view === "grid"} onClick={() => setView("grid")} className={`rounded p-2 ${view === "grid" ? "bg-[#555]" : "bg-[#222]"}`}><LayoutGrid size={20} aria-hidden="true" /></button><button type="button" aria-label="Vista de lista" aria-pressed={view === "list"} onClick={() => setView("list")} className={`rounded p-2 ${view === "list" ? "bg-[#555]" : "bg-[#222]"}`}><List size={20} aria-hidden="true" /></button></div></div></div>
      {loading ? <div className="grid min-h-[200px] place-items-center text-[#bbb]"><LoaderCircle className="animate-spin motion-reduce:animate-none" aria-label="Cargando biblioteca" /></div> : visible.length ? <GameList games={visible} metadata={metadata.entries} view={view} /> : <div className="flex min-h-[200px] flex-col items-center justify-center rounded border border-[#303030] p-6 text-center text-[#bbb]"><Gamepad2 size={32} aria-hidden="true" /><h3 className="mt-4 font-semibold text-[#eee]">{query ? "No encontramos juegos" : folderId ? "No hay juegos en esta carpeta" : "Tu biblioteca empieza aquí"}</h3><p className="mt-2 text-sm">{query ? "Prueba con otra búsqueda." : "Sincroniza o agrega juegos para verlos aquí."}</p></div>}
      {folders.error && <div className="mt-5 rounded border border-[#777] bg-[#303030] p-3 text-sm" role="alert">{folders.error} <button className="underline" onClick={() => void folders.refresh()}>Reintentar</button></div>}
      {!folderId && <FolderList folders={folders.folders} />}
    </div>}
  </main><AddDialog onAdded={() => { void folders.refresh(); void syncAddedFolder(); }} /><DiscoverDialog folder={null} games={games} onCloseFolder={() => {}} onAdded={added => { setGames(items => [...items.filter(item => !added.some(game => game.id === item.id)), ...added]); navigate(`/games/${encodeURIComponent(added[added.length - 1].id)}`, { state: { from: location.pathname } }); }} /><ProfilePanel isOpen={showProfiles} onClose={() => setShowProfiles(false)} profiles={profiles.profiles} activeProfile={profiles.activeProfile} avatar={profiles.avatar} background={profiles.background} gameCount={games.length} onSwitch={profiles.switchProfile} onCreate={profiles.createProfile} onDelete={profiles.deleteProfile} onSaveBackground={profiles.updateBackground} /></div>;
}
export default App;
