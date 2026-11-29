import type { MetadataState } from "../hooks/useMetadata";
import { metadataSources } from "../metadataSources";

export function CoverCredit({ metadata }: { metadata?: MetadataState }) {
  if (metadata?.status !== "available" || !metadata.data.coverUrl) return null;
  return <span className="block px-3 pt-2 text-[10px] text-[#bbb]">Carátula: {metadataSources[metadata.data.source].name}</span>;
}
