import { useEffect, useState } from "react";
import { Gamepad2 } from "lucide-react";
import type { Game } from "../../shared/rpc";
import { rpc } from "../rpc";
import type { MetadataState } from "../hooks/useMetadata";

export function Cover({ game, large = false, banner = false, metadata }: { game: Game; large?: boolean; banner?: boolean; metadata?: MetadataState }) {
  const [image, setImage] = useState<string | null>(null);
  const [failedSource, setFailedSource] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setImage(null);
    if (game.coverPath) void rpc.request.getCover({ id: game.id }).then(value => { if (active) setImage(value); }).catch(() => {});
    return () => { active = false; };
  }, [game.id, game.coverPath]);
  // A user-supplied cover always takes precedence, even if it cannot be loaded.
  const source = game.coverPath ? image : metadata?.status === "available" ? metadata.data.coverUrl : null;
  return <div className={`grid shrink-0 place-items-center overflow-hidden bg-[#303030] text-[#aaa] [&_img]:h-full [&_img]:w-full [&_img]:object-cover ${banner ? "aspect-[16/7] min-h-[200px] w-full rounded-none sm:min-h-[280px]" : large ? "aspect-[3/4] h-auto w-full rounded-none" : "h-[50px] w-[42px] rounded"}`}>
    {source && source !== failedSource ? <img src={source} alt="" onError={() => setFailedSource(source)} /> : <Gamepad2 aria-hidden="true" size={large ? 58 : 28} strokeWidth={1.2} />}
  </div>;
}
