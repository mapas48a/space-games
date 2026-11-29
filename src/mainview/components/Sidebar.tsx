import { Clock3, Gamepad2, Library, Plus, User } from "lucide-react";
import type { Game, Profile } from "../../shared/rpc";
import { formatTime } from "../utils";
import { Cover } from "./Cover";
import { Link, useLocation } from "react-router-dom";

export function Sidebar({
  games,
  selectedId,
  onAdd,
  activeProfile,
  avatar,
  onOpenProfiles,
}: {
  games: Game[];
  selectedId: string | null;
  onAdd: () => void;
  activeProfile?: Profile | null;
  avatar?: string | null;
  onOpenProfiles?: () => void;
}) {
  const location = useLocation();
  const recent = [...games].filter(game => game.lastPlayedAt).sort((a, b) => (b.lastPlayedAt ?? "").localeCompare(a.lastPlayedAt ?? ""));
  return <aside className="flex w-[230px] flex-none flex-col overflow-y-auto overscroll-contain border-r border-[#303030] bg-[#101010] px-4 pt-7 pb-5 max-[700px]:w-[170px] max-[700px]:px-[10px] max-[700px]:py-5 max-[480px]:w-[60px] max-[480px]:px-2">
    <div className="flex items-center gap-[10px] px-[10px] pb-5 max-[480px]:px-2 max-[480px]:pb-[30px] max-[480px]:[&>div:last-child]:hidden [&_strong]:text-lg"><div className="grid place-items-center text-[#eee]"><Gamepad2 size={21} /></div><div><strong>SPACE GAME</strong></div></div>
    {activeProfile && (
      <div className="mb-5 px-[2px] max-[480px]:hidden">
        <button
          type="button"
          onClick={onOpenProfiles}
          className="flex w-full items-center gap-2.5 rounded-lg border border-[#303030] bg-[#171717] p-2 hover:border-[#555] hover:bg-[#202020] transition-colors"
          title="Cambiar perfil"
        >
          <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full border border-[#555] bg-[#2a2a2a] flex items-center justify-center">
            {avatar ? (
              <img src={avatar} alt="" className="h-full w-full object-cover" />
            ) : (
              <User size={16} className="text-[#aaa]" />
            )}
          </div>
          <div className="min-w-0 flex-1 text-left">
            <div className="text-xs font-semibold text-white truncate">{activeProfile.name}</div>
            <div className="text-[10px] text-[#888]">Cambiar perfil</div>
          </div>
        </button>
      </div>
    )}
    <div className="mb-3 px-[10px] text-xs font-semibold text-[#aaa] max-[480px]:hidden">Biblioteca</div>
    <Link to="/" aria-label="Todos los juegos" className="flex items-center gap-[11px] rounded-[5px] bg-[#303030] p-[11px] text-[13px] font-semibold text-white max-[480px]:justify-center max-[480px]:text-[0px] max-[480px]:[&_span]:hidden [&_span]:ml-auto [&_span]:text-[#bbb]"><Library size={17} /> Todos los juegos <span>{games.length}</span></Link>
    <div className="flex items-center justify-between px-[10px] pt-8 pb-3 text-xs font-semibold text-[#aaa] max-[480px]:hidden"><span>Jugados recientemente</span><Clock3 size={15} /></div>
    <div className="grid gap-1 max-[480px]:hidden">{recent.length ? recent.map(game => <Link to={`/games/${encodeURIComponent(game.id)}`} state={{ from: location.pathname.startsWith("/folders/") ? location.pathname : "/" }} className={`flex w-full items-center gap-[10px] rounded-[5px] border p-[7px] text-left text-[#eee] hover:border-[#666] hover:bg-[#303030] ${selectedId === game.id ? "border-[#666] bg-[#303030]" : "border-transparent bg-transparent"}`} key={game.id}><Cover game={game} /><span className="min-w-0 truncate text-xs font-semibold [&_small]:mt-1 [&_small]:block [&_small]:text-[11px] [&_small]:font-normal [&_small]:text-[#aaa]">{game.title}<small>{formatTime(game.playtimeSeconds)}</small></span></Link>) : <p className="px-[10px] text-xs leading-normal text-[#aaa]">Tus juegos recientes aparecerán aquí.</p>}</div>
    <button className="flex items-center gap-[10px] border-0 bg-transparent px-[10px] py-4 text-left text-[13px] text-[#ddd] hover:text-white max-[480px]:hidden" onClick={onAdd}><Plus size={18} /> Agregar carpeta</button>
  </aside>;
}
