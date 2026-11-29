import { useEffect, useRef, useState, type FormEvent } from "react";
import { FolderOpen, ImagePlus, X } from "lucide-react";
import type { Folder } from "../../shared/rpc";
import { rpc } from "../rpc";
import { message } from "../utils";

const secondaryButton = "inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-[#555] bg-[#292929] px-4 text-sm font-medium text-[#eee] hover:not-disabled:bg-[#383838] focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-white/40 disabled:opacity-50";

export function AddDialog({ onAdded }: { onAdded: (folder: Folder) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState("");
  const [directory, setDirectory] = useState("");
  const [coverPath, setCoverPath] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    function open() {
      setTitle(""); setDirectory(""); setCoverPath(null); setPreview(null); setError("");
      if (!dialog.current?.open) dialog.current?.showModal();
    }
    window.addEventListener("launcher:add-folder", open);
    return () => window.removeEventListener("launcher:add-folder", open);
  }, []);

  async function chooseDirectory() {
    setError("");
    try {
      const path = await rpc.request.chooseDirectory({});
      if (path) setDirectory(path);
    } catch (cause) { setError(message(cause)); }
  }

  async function chooseImage() {
    setError("");
    try {
      const path = await rpc.request.chooseImage({});
      if (!path) return;
      setCoverPath(null); setPreview(null);
      const image = await rpc.request.previewImage({ path });
      if (!image) { setError("No se pudo cargar la imagen seleccionada. Elige otra imagen."); return; }
      setCoverPath(path); setPreview(image);
    } catch (cause) { setError(message(cause)); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (!title.trim()) { setError("Escribe un nombre para la carpeta."); return; }
    if (!directory) { setError("Selecciona un directorio."); return; }
    setBusy(true);
    try {
      const folder = await rpc.request.addFolder({ title: title.trim(), directoryPath: directory, ...(coverPath ? { coverPath } : {}) });
      onAdded(folder);
      dialog.current?.close();
    } catch (cause) { setError(message(cause)); } finally { setBusy(false); }
  }

  return <dialog ref={dialog} aria-labelledby="add-folder-title" aria-describedby="add-folder-description" className="m-auto max-h-[calc(100vh-32px)] w-[min(520px,calc(100%_-_32px))] overflow-auto overscroll-contain rounded-lg border border-[#484848] bg-[#202020] p-0 text-[#f2f2f2] shadow-2xl backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-black/75">
    <form onSubmit={submit} className="p-6 sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <div><h1 id="add-folder-title" className="m-0 text-xl font-semibold tracking-tight">Agregar carpeta</h1><p id="add-folder-description" className="mt-2 text-sm leading-relaxed text-[#aaa]">Elige un directorio y dale un nombre para encontrarlo en tu biblioteca.</p></div>
        <button type="button" className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-[#aaa] hover:bg-[#383838] hover:text-white focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-white/40" onClick={() => dialog.current?.close()} aria-label="Cerrar"><X size={19} /></button>
      </div>
      <div className="mt-6 space-y-5">
        <div><label htmlFor="folder-title" className="mb-2 block text-sm font-medium">Nombre de la carpeta</label><input id="folder-title" name="title" autoFocus required value={title} onChange={event => setTitle(event.target.value)} placeholder="Nombre de la carpeta" className="h-10 w-full rounded-md border border-[#555] bg-[#171717] px-3 text-sm text-[#eee] placeholder:text-[#777] focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-white/40" /></div>
        <div><p id="folder-directory-label" className="mb-2 text-sm font-medium">Directorio</p><button type="button" aria-labelledby="folder-directory-label folder-directory-value" onClick={() => void chooseDirectory()} className="flex min-h-12 w-full items-center gap-3 rounded-md border border-[#555] bg-[#171717] px-3 text-left text-sm text-[#eee] hover:border-[#888] focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-white/40"><FolderOpen size={19} className="shrink-0 text-[#aaa]" aria-hidden="true" /><span id="folder-directory-value" className="min-w-0 flex-1 break-all">{directory || "Seleccionar directorio"}</span><span className="shrink-0 text-xs text-[#aaa]">Examinar</span></button></div>
        <div><p className="mb-2 text-sm font-medium">Imagen <span className="font-normal text-[#aaa]">(opcional)</span></p><div className="flex min-h-36 flex-col items-center justify-center gap-3 rounded-md border border-dashed border-[#666] bg-[#1a1a1a] p-4 text-center">{preview ? <img src={preview} alt="Vista previa de la imagen seleccionada" className="max-h-36 max-w-full rounded object-contain" /> : <><ImagePlus size={25} strokeWidth={1.5} className="text-[#aaa]" aria-hidden="true" /><p className="text-sm text-[#aaa]">Añade una imagen para identificar tu carpeta.</p></>}<button type="button" className={secondaryButton} onClick={() => void chooseImage()}><ImagePlus size={16} aria-hidden="true" />{preview ? "Cambiar imagen" : "Añadir imagen"}</button>{preview && <button type="button" className="text-xs text-[#aaa] underline underline-offset-4 hover:text-white focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-white/40" onClick={() => { setCoverPath(null); setPreview(null); }}>Quitar imagen</button>}</div></div>
      </div>
      {error && <p className="mt-5 rounded-md border border-[#777] bg-[#303030] p-3 text-sm text-[#eee]" role="alert">{error}</p>}
      <div className="mt-7 flex justify-end gap-2"><button type="button" className={secondaryButton} onClick={() => dialog.current?.close()} disabled={busy}>Cancelar</button><button type="submit" disabled={busy} className="inline-flex min-h-10 items-center justify-center rounded-md border border-[#f2f2f2] bg-[#f2f2f2] px-4 text-sm font-medium text-[#171717] hover:not-disabled:bg-[#ccc] focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-white/40 disabled:opacity-50">{busy ? "Agregando…" : "Agregar carpeta"}</button></div>
    </form>
  </dialog>;
}
