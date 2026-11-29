# Arquitectura de Electrobun y RPC

## Procesos y recursos

Electrobun arranca el proceso principal con Bun desde `src/bun/index.ts`, según `electrobun.config.ts`. Ese proceso crea un `BrowserWindow` y decide qué URL carga su webview. React se ejecuta en la webview, no en el proceso Bun. La interfaz y el backend tienen privilegios distintos: el backend puede acceder al sistema local y la interfaz solicita operaciones mediante RPC.

```text
React en la webview  <── RPC tipado ──>  proceso Bun
       │                                    │
       └── recursos de Vite                 └── sistema local
```

Vite toma `src/mainview/` como raíz y genera `dist/`. La configuración de Electrobun copia `dist/index.html` y `dist/assets` a `views/mainview/`. En el canal de desarrollo, Bun prueba `http://localhost:5173` con una petición `HEAD`. Si la conexión funciona, usa esa URL; en caso contrario usa `views://mainview/index.html`. En los demás canales usa los recursos empaquetados.

## Contrato RPC

`src/shared/rpc.ts` define `LauncherRPC`, compartido por la webview y Bun. La sección `bun.requests` declara las peticiones que atiende el backend. Cada petición tiene parámetros y respuesta tipados. El contrato no declara peticiones ni mensajes de aplicación en sentido contrario.

| Petición | Parámetros | Respuesta |
| --- | --- | --- |
| `listGames` | `{}` | `Game[]` |
| `lookupIgdb` | `executablePath` | `{ title, summary, coverUrl, source }` o `null` |
| `addGame` | `title`, `executablePath`, `coverPath` opcional | `Game` |
| `updateGame` | `id`, `title`, `executablePath`, `coverPath` | `Game` |
| `removeGame` | `id` | `boolean` |
| `scanDirectory` | `directory` | `ExecutableCandidate[]` |
| `discoverGames` | `{}` | `ExecutableCandidate[]` |
| `chooseDirectory` | `{}` | ruta o `null` |
| `chooseImage` | `{}` | ruta o `null` |
| `getCover` | `id` | `string` o `null` |
| `launchGame` | `id` | `Game` |

`Game` contiene `id`, `title`, `executablePath`, `coverPath`, `playtimeSeconds`, `lastPlayedAt` e `isRunning`. La portada y la fecha del último uso pueden ser `null`. Un `ExecutableCandidate` contiene `title`, `executablePath` y `coverPath`, que puede ser `null`. Consulta el archivo del contrato para los tipos exactos.

`lookupIgdb` consulta IGDB si está configurado y, si no encuentra resultado o falla, consulta Steam. `source` identifica `igdb` o `steam`; `summary` y `coverUrl` pueden ser `null`. La respuesta `null` no distingue ausencia de coincidencia, ambigüedad o indisponibilidad. La búsqueda envía solo el nombre normalizado del ejecutable y no modifica la biblioteca. OAuth y la caché residen en Bun; consulta la configuración en el [README](../README.md).

## Conexión y uso

Bun carga la biblioteca y registra los manejadores con `BrowserView.defineRPC<LauncherRPC>` en `src/bun/index.ts`. Después entrega el objeto `rpc` a `BrowserWindow`. En `src/mainview/App.tsx`, `Electroview.defineRPC<LauncherRPC>` crea el extremo complementario, y `new Electroview({ rpc })` lo conecta cuando existe `window.__electrobun`. La interfaz invoca `rpc.request` para enviar peticiones. Electrobun correlaciona cada petición con su respuesta o error. Bun y la webview configuran por separado un límite de 120 segundos para sus propias solicitudes salientes. Los errores deben tratarse en la interfaz: el tipo compartido no garantiza que una operación de archivos o un proceso tenga éxito.

Por ejemplo, la interfaz solicita `listGames` con `{}` y recibe una lista de `Game`. Para añadir una entrada, solicita `addGame` con título y ruta absoluta del ejecutable. Para iniciarla, envía su `id` a `launchGame`. No se envían argumentos al programa. `getCover` devuelve una URL `data:` o `null` para una imagen ausente, no admitida o de más de 10 MiB.

`src/bun/library.ts` guarda `library.json` en el directorio de datos del usuario, bajo `launcher-games`. En Linux usa `XDG_DATA_HOME` o `~/.local/share`; en macOS usa `~/Library/Application Support`; en Windows usa `APPDATA` o `~/AppData/Roaming`. El archivo incluye el tiempo acumulado y la fecha de último uso. `isRunning` representa el estado del proceso actual y no se guarda.

La exploración examina hasta tres niveles por debajo de la raíz, 5000 entradas y 500 resultados por raíz. Omite nombres ocultos y no sigue enlaces simbólicos durante el recorrido. El descubrimiento automático consulta ubicaciones habituales de Steam y juegos según el sistema operativo. Los resultados son candidatos, no una garantía de que sean juegos. La búsqueda no utiliza la red. Puede reutilizar el título y la portada de una única coincidencia en la biblioteca guardada, comparando el nombre normalizado del ejecutable sin extensión. Una imagen coincidente en la misma carpeta, o llamada `cover` o `folder`, tiene prioridad. Si hay varias coincidencias de metadatos, no las resuelve. `getCover` requiere el identificador de un juego ya agregado.

### Límites de descubrimiento en Linux

La implementación no integra fastgrep: usa `readdir`, `stat` y comprobaciones de archivos de Bun y Node. En Linux, busca en las carpetas guardadas y en ubicaciones habituales de Steam y `~/Games`. Los archivos Windows `.exe` con cabecera PE válida se detectan sin permiso de ejecución y se lanzan mediante Wine disponible en `PATH`. No consulta bibliotecas adicionales de Steam ni configura Proton. Los filtros de herramientas e instaladores son heurísticos y pueden omitir juegos o incluir programas ajenos.

## Seguridad

El contrato de TypeScript facilita la integración, pero no valida datos durante la ejecución. El backend comprueba que el título no esté vacío, que las rutas sean absolutas y que el ejecutable exista y sea ejecutable. También evita duplicados por ruta. En Windows acepta ejecutables con extensión `.exe` o `.com`. La portada debe ser un archivo. `launchGame` utiliza `Bun.spawn` sin intérprete de comandos: inicia el ejecutable directamente o, para archivos Windows en otros sistemas, mediante Wine.

Estas comprobaciones no constituyen una autorización: la interfaz puede solicitar la exploración de una ruta absoluta y registrar un ejecutable local. Trata la webview como contenido privilegiado. Antes de ampliar el contrato, valida las entradas en Bun y limita las operaciones expuestas; no agregues una operación genérica para ejecutar comandos.

En desarrollo, cualquier servicio que responda en `localhost:5173` puede ser cargado como interfaz. Ejecuta el servidor Vite solo en un entorno confiable, mantén el puerto bajo tu control y no cargues contenido remoto o no confiable en una webview con acceso al puente RPC. Las capacidades del backend deben mantenerse limitadas incluso si la interfaz se ve comprometida.

Las rutas locales y los metadatos de juegos pueden contener información personal. No registres ni compartas estos datos sin necesidad. Antes de distribuir la aplicación, revisa las políticas de navegación y la superficie RPC de la versión concreta de Electrobun utilizada.

## Ejecución y compilación

Consulta los comandos y requisitos en el [README](../README.md). `hutch run dev:hmr` arranca Vite y la aplicación concurrentemente. El sondeo de la URL ocurre al crear la ventana, por lo que una carrera de arranque puede causar que la aplicación use los recursos empaquetados. Si sucede, reinicia la aplicación con Vite ya disponible.
