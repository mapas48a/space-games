import type { MetadataState } from "../hooks/useMetadata";

export function MetadataDetails({ metadata, onRetry }: { metadata?: MetadataState; onRetry: () => void }) {
  return <div className="mt-3 text-xs leading-relaxed text-[#bbb]">
    {metadata?.status === "available" ? <>
      <p className="font-semibold text-[#eee]">{metadata.data.title}</p>
      {metadata.data.summary && <p className="mt-1 whitespace-pre-line">{metadata.data.summary}</p>}
      <p className="mt-2 text-[#aaa]">Datos proporcionados por {metadata.data.source === "igdb" ? <a className="underline" href="https://www.igdb.com/" target="_blank" rel="noreferrer">IGDB</a> : <a className="underline" href="https://store.steampowered.com/" target="_blank" rel="noreferrer">Steam</a>}.</p>
    </> : metadata?.status === "unavailable" ? <p role="status">Metadatos no disponibles: no hay coincidencia o el servicio no está disponible. <button className="underline" onClick={onRetry}>Reintentar</button></p> : <p>Consultando metadatos…</p>}
  </div>;
}
