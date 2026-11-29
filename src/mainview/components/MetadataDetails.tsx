import type { MetadataState } from "../hooks/useMetadata";
import { metadataSources } from "../metadataSources";
import { rpc } from "../rpc";

export function MetadataDetails({ metadata, onRetry }: { metadata?: MetadataState; onRetry: () => void }) {
  return <div className="mt-3 text-xs leading-relaxed text-[#bbb]">
    {metadata?.status === "available" ? <>
      <p className="text-base font-semibold text-[#eee]">{metadata.data.title}</p>
      {metadata.data.developer && <p className="text-xs text-[#888] mt-0.5">Desarrollador: <span className="text-[#ccc]">{metadata.data.developer}</span></p>}
      {metadata.data.summary && <p className="mt-2 whitespace-pre-line text-sm text-[#ddd]">{metadata.data.summary}</p>}
      {metadata.data.description && metadata.data.description !== metadata.data.summary && (
        <p className="mt-2 text-xs leading-relaxed text-[#aaa] line-clamp-4">{metadata.data.description}</p>
      )}
      {metadata.data.screenshots && metadata.data.screenshots.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-semibold text-[#aaa] mb-2">Capturas de pantalla</p>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {metadata.data.screenshots.map((url, i) => (
              <img key={i} src={url} alt="" className="h-28 w-48 shrink-0 rounded-md object-cover border border-[#444]" />
            ))}
          </div>
        </div>
      )}
      <p className="mt-4 text-[#aaa]">Datos proporcionados por <a className="underline" href={metadataSources[metadata.data.source].url} target="_blank" rel="noreferrer" onClick={event => { if (window.__electrobun) { event.preventDefault(); void rpc.request.openMetadataSource({ source: metadata.data.source }); } }}>{metadataSources[metadata.data.source].name}</a>.</p>
    </> : metadata?.status === "unavailable" ? <p role="status">Metadatos no disponibles: no hay coincidencia o el servicio no está disponible. <button className="underline" onClick={onRetry}>Reintentar</button></p> : <p>Consultando metadatos…</p>}
  </div>;
}
