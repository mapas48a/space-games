import type { MetadataState } from "../hooks/useMetadata";

export function CoverCredit({ metadata }: { metadata?: MetadataState }) {
  if (metadata?.status !== "available" || !metadata.data.coverUrl) return null;
  return <span className="block px-3 pt-2 text-[10px] text-[#bbb]">Carátula: {metadata.data.source === "igdb" ? "IGDB" : "Steam"}</span>;
}
