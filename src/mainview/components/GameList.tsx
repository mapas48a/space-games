import { Link, useLocation } from "react-router-dom";
import type { Game } from "../../shared/rpc";
import type { MetadataState } from "../hooks/useMetadata";
import { formatTime } from "../utils";
import { Cover } from "./Cover";
import { CoverCredit } from "./CoverCredit";

export function GameList({ games, metadata, view }: { games: Game[]; metadata: Record<string, MetadataState>; view: "grid" | "list" }) {
  const location = useLocation();
  return <ul role="list" className={view === "grid" ? "grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-[18px] max-[480px]:grid-cols-[repeat(auto-fill,minmax(120px,1fr))]" : "grid gap-2"}>
    {games.map(game => <li key={game.id}><Link to={`/games/${encodeURIComponent(game.id)}`} state={{ from: location.pathname }} className={`flex h-full min-w-0 overflow-hidden rounded-md border border-[#404040] bg-[#202020] text-left text-[#eee] hover:border-[#aaa] focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-white/40 ${view === "grid" ? "flex-col" : "items-center gap-4 p-2"}`}>
      {view === "grid" ? <div><Cover game={game} large metadata={metadata[game.executablePath]} />{!game.coverPath && <CoverCredit metadata={metadata[game.executablePath]} />}</div> : <Cover game={game} />}
      <span className="flex min-w-0 flex-col gap-1 p-3"><strong className="truncate text-sm">{game.title}</strong><small className="text-xs text-[#aaa]">{formatTime(game.playtimeSeconds)}</small></span>
    </Link></li>)}
  </ul>;
}
