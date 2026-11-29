import { useCallback, useEffect, useState } from "react";
import type { Folder } from "../../shared/rpc";
import { rpc } from "../rpc";
import { message } from "../utils";

export function useFolders() {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    try { setFolders(await rpc.request.listFolders({})); setError(""); }
    catch (cause) { setError(message(cause)); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  return { folders, error, refresh };
}
