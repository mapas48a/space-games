export function formatTime(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours ? `${hours} h ${minutes} min` : `${minutes} min`;
}
export function formatDate(value: string | null) {
  if (!value) return "Aún no jugado";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Fecha desconocida" : new Intl.DateTimeFormat("es", { day: "numeric", month: "short", year: "numeric" }).format(date);
}
export function isWithinFolder(folder: string, executable: string) {
  const windows = /^[a-z]:[\\/]/i.test(folder) || folder.startsWith("\\\\");
  const normalize = (path: string) => {
    const normalized = windows ? path.replace(/\\/g, "/").toLowerCase() : path;
    return normalized.replace(/\/+$/, "") || "/";
  };
  const directory = normalize(folder);
  const path = normalize(executable);
  return path.startsWith(directory === "/" ? "/" : `${directory}/`);
}
export function message(cause: unknown) { return cause instanceof Error ? cause.message : "No se pudo completar la operación. Inténtalo de nuevo."; }
