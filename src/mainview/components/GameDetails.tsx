import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Play, Trash2, Trophy, User } from "lucide-react";
import type { Game, ProfileLeaderboardEntry } from "../../shared/rpc";
import type { MetadataState } from "../hooks/useMetadata";
import { formatDate, formatTime } from "../utils";
import { Cover } from "./Cover";
import { CoverCredit } from "./CoverCredit";
import { MetadataDetails } from "./MetadataDetails";
import { rpc } from "../rpc";

export function GameDetails({ game, metadata, launching, backLabel = "Volver a la biblioteca", onBack, onLaunch, onRemove, onRetryMetadata }: {
  game: Game;
  metadata?: MetadataState;
  launching: boolean;
  backLabel?: string;
  onBack: () => void;
  onLaunch: (game: Game) => void;
  onRemove: (game: Game) => void;
  onRetryMetadata: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [leaderboard, setLeaderboard] = useState<ProfileLeaderboardEntry[]>([]);
  const [avatarMap, setAvatarMap] = useState<Record<string, string | null>>({});

  useEffect(() => { heading.current?.focus(); }, [game.id]);

  useEffect(() => {
    let active = true;
    void rpc.request.getGameLeaderboard({ gameId: game.id }).then((data) => {
      if (active) {
        setLeaderboard(data);
        for (const entry of data) {
          if (entry.avatarPath && !avatarMap[entry.profileId]) {
            void rpc.request.getProfileAvatar({ id: entry.profileId }).then((img) => {
              if (active) setAvatarMap((prev) => ({ ...prev, [entry.profileId]: img }));
            });
          }
        }
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [game.id, game.playtimeSeconds]);

  return <article className="mx-auto w-full max-w-[1600px] px-9 py-[34px] max-[700px]:px-5 max-[480px]:px-[14px]">
    <button type="button" onClick={onBack} className="mb-6 inline-flex min-h-10 items-center gap-2 rounded text-sm text-[#ccc] hover:text-white"><ArrowLeft size={17} aria-hidden="true" /> {backLabel}</button>
    <div className="overflow-hidden rounded-lg border border-[#383838] bg-[#202020]">
      <div className="relative">
        <Cover game={game} metadata={metadata} banner />
        <div className="absolute inset-0 bg-gradient-to-t from-[#202020] via-[#202020]/40 to-transparent" />
      </div>
      {!game.coverPath && <CoverCredit metadata={metadata} />}

      <div className="relative -mt-16 flex flex-col gap-6 p-5 sm:-mt-24 sm:flex-row sm:items-end sm:p-8">
        <div className="h-44 w-32 shrink-0 overflow-hidden rounded-lg border-2 border-[#555] bg-[#292929] shadow-2xl sm:h-60 sm:w-44 [&_img]:h-full [&_img]:w-full [&_img]:object-cover">
          <Cover game={game} metadata={metadata} large />
        </div>
        <div className="min-w-0 flex-1">
          <h1 ref={heading} tabIndex={-1} className="m-0 text-[clamp(1.75rem,1.2rem+2vw,2.75rem)] leading-tight font-bold text-white">{game.title}</h1>
          <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-4 text-sm">
            <div><dt className="text-[#aaa]">Tiempo jugado total</dt><dd className="mt-1 font-semibold text-[#eee]">{formatTime(game.playtimeSeconds)}</dd></div>
            <div><dt className="text-[#aaa]">Última vez</dt><dd className="mt-1 font-semibold text-[#eee]">{formatDate(game.lastPlayedAt)}</dd></div>
          </dl>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[5px] bg-[#f2f2f2] px-6 text-sm font-semibold text-[#171717] hover:not-disabled:bg-[#ccc] focus-visible:outline-1 focus-visible:outline-white/40" onClick={() => onLaunch(game)} disabled={launching || game.isRunning}><Play size={17} fill="currentColor" aria-hidden="true" />{game.isRunning ? "En ejecución" : launching ? "Iniciando…" : "Jugar"}</button>
            <button type="button" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[5px] border border-[#666] bg-transparent px-4 text-sm font-semibold text-[#eee] hover:bg-[#383838] focus-visible:outline-1 focus-visible:outline-white/40" onClick={() => onRemove(game)}><Trash2 size={17} aria-hidden="true" /> Quitar de la biblioteca</button>
          </div>
        </div>
      </div>

      <div className="px-5 pb-8 sm:px-8 border-t border-[#2e2e2e] pt-6">
        {leaderboard.length > 0 && (
          <div className="mb-8 rounded-lg border border-[#333] bg-[#1a1a1a] p-4">
            <h2 className="text-sm font-semibold text-[#ccc] flex items-center gap-2 mb-3">
              <Trophy size={16} className="text-[#ffd54f]" /> Quién ha jugado más a este juego
            </h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {leaderboard.map((entry, idx) => {
                const photo = avatarMap[entry.profileId];
                return (
                  <div key={entry.profileId} className="flex items-center gap-3 rounded-md bg-[#242424] p-3 border border-[#353535]">
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      idx === 0 ? "bg-[#ffd54f] text-[#141414]" : idx === 1 ? "bg-[#cfd8dc] text-[#141414]" : idx === 2 ? "bg-[#d7ccc8] text-[#141414]" : "bg-[#333] text-[#aaa]"
                    }`}>
                      {idx + 1}
                    </span>
                    <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full border border-[#555] bg-[#333] flex items-center justify-center">
                      {photo ? (
                        <img src={photo} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <User size={16} className="text-[#888]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-white truncate">{entry.profileName}</div>
                      <div className="text-[11px] text-[#aaa]">{formatTime(entry.playtimeSeconds)}</div>
                    </div>
                    {idx === 0 && <span className="text-[10px] font-bold text-[#ffd54f] bg-[#ffd54f]/15 px-2 py-0.5 rounded">Récord</span>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <MetadataDetails metadata={metadata} onRetry={onRetryMetadata} />
      </div>
    </div>
  </article>;
}
