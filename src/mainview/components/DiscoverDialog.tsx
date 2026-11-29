import { useEffect, useRef, useState } from "react";
import { Gamepad2, X } from "lucide-react";
import type { ExecutableCandidate, Folder, Game } from "../../shared/rpc";
import { rpc } from "../rpc";
import { message } from "../utils";

export function DiscoverDialog({ folder, games, onCloseFolder, onAdded }: { folder: Folder | null; games: Game[]; onCloseFolder: () => void; onAdded: (games: Game[]) => void }) {
  const catalog = useRef(games);
  catalog.current = games;
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef(0);
  const [source, setSource] = useState<Folder | null>(null);
  const [candidates, setCandidates] = useState<ExecutableCandidate[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [phase, setPhase] = useState<"idle" | "scanning" | "adding">("idle");
  const [error, setError] = useState("");

  async function open(target: Folder | null) {
    const current = ++request.current;
    setSource(target); setCandidates([]); setSelected([]); setError(""); setPhase("scanning");
    if (!dialog.current?.open) dialog.current?.showModal();
    try {
      const found = target ? await rpc.request.scanDirectory({ directory: target.directoryPath }) : await rpc.request.discoverGames({});
      if (request.current === current) setCandidates(found.filter(candidate => !catalog.current.some(game => game.executablePath === candidate.executablePath)));
    } catch (cause) { if (request.current === current) setError(message(cause)); }
    finally { if (request.current === current) setPhase("idle"); }
  }

  useEffect(() => {
    const discover = () => void open(null);
    window.addEventListener("launcher:discover", discover);
    return () => window.removeEventListener("launcher:discover", discover);
  }, []);
  useEffect(() => { if (folder) void open(folder); }, [folder]);

  function close() {
    if (phase === "adding") return;
    ++request.current;
    dialog.current?.close();
    onCloseFolder();
  }

  async function addSelected() {
    setPhase("adding"); setError("");
    const added: Game[] = [];
    try {
      for (const candidate of candidates.filter(item => selected.includes(item.executablePath))) {
        const game = await rpc.request.addGame(candidate);
        added.push(game);
        setSelected(current => current.filter(path => path !== candidate.executablePath));
        setCandidates(current => current.filter(item => item.executablePath !== candidate.executablePath));
      }
      dialog.current?.close();
      onCloseFolder();
    } catch (cause) { setError(message(cause)); }
    finally { if (added.length) onAdded(added); setPhase("idle"); }
  }

  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); close(); }} className="m-auto max-h-[calc(100vh-32px)] w-[min(540px,calc(100%_-_32px))] overflow-auto rounded-lg border border-[#555] bg-[#202020] p-[26px] text-[#f2f2f2] backdrop:bg-black/75" aria-labelledby="discover-title"><div className="mb-6 flex justify-between gap-5 [&_h1]:m-0 [&_h1]:text-[21px] [&_p]:mt-2 [&_p]:text-[13px] [&_p]:text-[#bbb]"><div><h1 id="discover-title">{source ? `Explorar ${source.title}` : "Buscar juegos"}</h1><p>{source ? `Buscando en ${source.directoryPath} y sus subcarpetas.` : "Busca juegos disponibles y selecciona los que quieras agregar."}</p></div><button type="button" className="inline-grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[5px] border border-transparent bg-transparent text-[#ccc] hover:bg-[#383838] hover:text-white disabled:opacity-50" onClick={close} disabled={phase === "adding"} aria-label="Cerrar"><X size={20} /></button></div>
    {phase === "scanning" ? <p className="py-5 text-[13px] text-[#bbb]" role="status">Buscando juegos compatibles…</p> : error && !candidates.length ? null : !candidates.length ? <p className="py-5 text-[13px] leading-normal text-[#bbb]">No encontramos juegos nuevos compatibles{source ? " en esta carpeta" : ""}. Comprueba que contiene ejecutables compatibles con este sistema.</p> : <fieldset className="grid max-h-[300px] gap-[7px] overflow-auto"><legend className="mb-2 text-sm text-[#bbb]">Selecciona los juegos que quieras agregar</legend>{candidates.map(candidate => <label className={`flex cursor-pointer items-center gap-3 rounded-[5px] border p-3 [&>svg]:shrink-0 [&>svg]:text-[#bbb] [&>span]:min-w-0 [&_strong]:block [&_strong]:truncate [&_strong]:text-xs [&_small]:mt-[5px] [&_small]:block [&_small]:truncate [&_small]:text-[11px] [&_small]:text-[#bbb] [&_input]:h-[17px] [&_input]:w-[17px] [&_input]:shrink-0 [&_input]:accent-[#a2d3ab] ${selected.includes(candidate.executablePath) ? "border-[#a2d3ab] bg-[rgba(61,115,72,0.35)]" : "border-[#606060] bg-[#191919]"}`} key={candidate.executablePath}><input type="checkbox" disabled={phase === "adding"} checked={selected.includes(candidate.executablePath)} onChange={event => setSelected(current => event.target.checked ? [...current, candidate.executablePath] : current.filter(path => path !== candidate.executablePath))} /><Gamepad2 size={20} aria-hidden="true" /><span><strong>{candidate.title}</strong><small title={candidate.executablePath}>{candidate.executablePath}</small></span></label>)}</fieldset>}
    {error && <p className="rounded-[5px] border border-[#777] bg-[#303030] p-3 text-[13px] text-[#eee]" role="alert">{error}</p>}<div className="mt-[26px] flex justify-end gap-[9px]"><button type="button" className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-[5px] border border-[#555] bg-[#292929] px-[15px] text-[13px] font-semibold text-[#eee] hover:not-disabled:bg-[#383838] disabled:opacity-50" onClick={close} disabled={phase === "adding"}>Cancelar</button><button type="button" className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-[5px] border border-[#f2f2f2] bg-[#f2f2f2] px-[15px] text-[13px] font-semibold text-[#171717] hover:not-disabled:bg-[#ccc] disabled:opacity-50" disabled={phase !== "idle" || !selected.length} onClick={() => void addSelected()}>{phase === "adding" ? "Agregando…" : `Agregar seleccionados (${selected.length})`}</button></div>
  </dialog>;
}
