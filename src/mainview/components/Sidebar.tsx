import { Clock3, Gamepad2, Library, Plus } from "lucide-react";
import type { Game } from "../../shared/rpc";
import { formatTime } from "../utils";
import { Cover } from "./Cover";

export function Sidebar({ games, selectedId, onSelect, onAdd }: { games: Game[]; selectedId: string | null; onSelect: (id: string) => void; onAdd: () => void }) {
  const recent = [...games].filter(game => game.lastPlayedAt).sort((a, b) => (b.lastPlayedAt ?? "").localeCompare(a.lastPlayedAt ?? ""));
  return <aside className="flex w-[230px] flex-none flex-col overflow-y-auto overscroll-contain border-r border-[#303030] bg-[#101010] px-4 pt-7 pb-5 max-[700px]:w-[170px] max-[700px]:px-[10px] max-[700px]:py-5 max-[480px]:w-[60px] max-[480px]:px-2">
    <div className="flex items-center gap-[10px] px-[10px] pb-[38px] max-[480px]:px-2 max-[480px]:pb-[30px] max-[480px]:[&>div:last-child]:hidden [&_strong]:text-lg"><div className="grid place-items-center text-[#eee]"><Gamepad2 size={21} /></div><div><strong>spaceGame</strong></div></div>
    <div className="mb-3 px-[10px] text-xs font-semibold text-[#aaa] max-[480px]:hidden">Biblioteca</div>
    <div className="flex items-center gap-[11px] rounded-[5px] bg-[#303030] p-[11px] text-[13px] font-semibold text-white max-[480px]:justify-center max-[480px]:text-[0px] max-[480px]:[&_span]:hidden [&_span]:ml-auto [&_span]:text-[#bbb]"><Library size={17} /> Todos los juegos <span>{games.length}</span></div>
    <div className="flex items-center justify-between px-[10px] pt-8 pb-3 text-xs font-semibold text-[#aaa] max-[480px]:hidden"><span>Jugados recientemente</span><Clock3 size={15} /></div>
    <div className="grid gap-1 max-[480px]:hidden">{recent.length ? recent.map(game => <button className={`flex w-full items-center gap-[10px] rounded-[5px] border p-[7px] text-left text-[#eee] hover:border-[#666] hover:bg-[#303030] ${selectedId === game.id ? "border-[#666] bg-[#303030]" : "border-transparent bg-transparent"}`} key={game.id} onClick={() => onSelect(game.id)}><Cover game={game} /><span className="min-w-0 truncate text-xs font-semibold [&_small]:mt-1 [&_small]:block [&_small]:text-[11px] [&_small]:font-normal [&_small]:text-[#aaa]">{game.title}<small>{formatTime(game.playtimeSeconds)}</small></span></button>) : <p className="px-[10px] text-xs leading-normal text-[#aaa]">Tus juegos recientes aparecerán aquí.</p>}</div>
    <button className="flex items-center gap-[10px] border-0 bg-transparent px-[10px] py-4 text-left text-[13px] text-[#ddd] hover:text-white max-[480px]:hidden" onClick={onAdd}><Plus size={18} /> Agregar carpeta</button>
  </aside>;
}
