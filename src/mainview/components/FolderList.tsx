import { useEffect, useState } from "react";
import { Folder as FolderIcon } from "lucide-react";
import type { Folder } from "../../shared/rpc";
import { rpc } from "../rpc";

function FolderCard({ folder, onExplore }: { folder: Folder; onExplore: (folder: Folder) => void }) {
  const [image, setImage] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setImage(null);
    if (folder.coverPath) void rpc.request.getFolderCover({ id: folder.id }).then(value => { if (active) setImage(value); }).catch(() => {});
    return () => { active = false; };
  }, [folder.id, folder.coverPath]);
  return <article className="min-w-0 overflow-hidden rounded-md border border-[#404040] bg-[#202020]">
    <div className="grid aspect-[16/9] place-items-center overflow-hidden bg-[#292929] text-[#aaa]">{image ? <img src={image} alt="" className="h-full w-full object-cover" /> : <FolderIcon size={36} strokeWidth={1.3} aria-hidden="true" />}</div>
    <div className="p-3"><h3 className="truncate text-sm font-semibold text-[#eee]">{folder.title}</h3><p className="mt-1 truncate text-xs text-[#aaa]" title={folder.directoryPath}>{folder.directoryPath}</p><button type="button" className="mt-3 min-h-10 w-full rounded-md border border-[#666] bg-[#292929] px-3 text-sm font-medium text-[#eee] hover:bg-[#383838] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" onClick={() => onExplore(folder)} aria-label={`Explorar juegos en ${folder.title}`}>Explorar juegos</button></div>
  </article>;
}

export function FolderList({ folders, onExplore }: { folders: Folder[]; onExplore: (folder: Folder) => void }) {
  return <section className="mt-10" aria-labelledby="folders-heading"><div className="mb-5"><h2 id="folders-heading" className="text-[17px] font-semibold">Carpetas <span className="ml-1 text-xs text-[#aaa]">{folders.length}</span></h2><p className="mt-1.5 text-xs text-[#aaa]">Directorios agregados a tu biblioteca</p></div>{folders.length ? <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-[18px]">{folders.map(folder => <FolderCard key={folder.id} folder={folder} onExplore={onExplore} />)}</div> : <p className="rounded-md border border-[#303030] p-5 text-sm text-[#aaa]">Aún no has agregado carpetas.</p>}</section>;
}
