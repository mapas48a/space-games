# Launcher de juegos

Aplicación de escritorio con Electrobun, Bun y una interfaz React. El proceso Bun crea la ventana nativa. Vite compila la interfaz que se carga en la webview.

## Requisitos

- Hutch disponible en el `PATH`. El proyecto fija Hutch CLI 0.30.0 y Electrobun 2.0.7 en `hutch.config.ts`.
- Las dependencias de compilación y ejecución de Electrobun correspondientes al sistema operativo.

## Ejecución

Desde la raíz del proyecto:

```bash
hutch run install
hutch run dev
```

`dev` prepara Electrobun, compila la interfaz y ejecuta la aplicación con vigilancia de archivos. Para iniciar Vite con actualización de módulos en caliente, usa `hutch run dev:hmr`. Vite requiere el puerto 5173 libre. En el canal de desarrollo, el proceso Bun intenta conectar con `http://localhost:5173`; si falla, carga los recursos empaquetados. Una respuesta HTTP al sondeo no garantiza que el servidor sea el Vite de este proyecto.

Para compilar una distribución, ejecuta `hutch run build` para el canal estable o `hutch run build:canary` para el canal canary. Ambas tareas compilan la interfaz antes de invocar Electrobun.

## Detección de juegos

La búsqueda automática incluye las carpetas guardadas y las ubicaciones habituales de Steam y Games. La exploración también permite elegir una carpeta. Examina hasta tres niveles de subcarpetas, 5000 entradas y 500 candidatos por carpeta. Omite archivos ocultos, directorios habituales de recursos y dependencias, y nombres habituales de instaladores y herramientas. Son reglas heurísticas: pueden omitir juegos o incluir programas que no sean juegos. Revisa cada resultado antes de agregarlo.

En Linux y macOS, los ejecutables nativos necesitan permiso de ejecución. Los archivos `.exe` con cabecera PE se aceptan sin ese permiso y se inician con `wine`, que debe estar instalado y disponible en `PATH`. No se garantiza que Wine pueda ejecutar cada juego. La detección no sigue enlaces simbólicos ni busca bibliotecas Steam adicionales configuradas fuera de las rutas habituales. Puedes agregar manualmente un ejecutable compatible que no aparezca en los resultados.

## Metadatos opcionales

La consulta de metadatos utiliza los catálogos públicos de Steam y FreeToGame sin credenciales. Steam cubre también juegos de pago; FreeToGame solo incluye juegos gratuitos. Para priorizar IGDB, configura **ambas** variables `TWITCH_CLIENT_ID` y `TWITCH_CLIENT_SECRET` en el entorno del proceso que inicia la aplicación. Obtén tus propias credenciales de Twitch; no las incluyas en el código ni las compartas. El proceso Bun obtiene y conserva el token OAuth en memoria; no lo envía a la interfaz. Si falta cualquiera de las variables, IGDB permanece desactivado.

La consulta envía a los proveedores el nombre del ejecutable normalizado, no su ruta. Solo acepta una coincidencia normalizada única; puede no reconocer nombres abreviados o mostrar ninguna coincidencia si hay ambigüedad. Los resultados se guardan en una caché temporal en memoria; los errores de red no se guardan. La consulta es independiente de la biblioteca local: un fallo de red no impide listar, sincronizar o iniciar juegos. Las portadas son URL HTTPS externas y su carga en la interfaz implica una conexión al proveedor de imágenes.

## Perfiles y fondo

Cada perfil guarda su avatar y la apariencia del hero de la biblioteca: un color predefinido, un color personalizado o una imagen local. El panel de perfiles se abre desde el hero o desde el botón del perfil en la barra lateral. Los datos se conservan en la base de datos local de perfiles.

## Integración continua

Todo pull request dirigido a `main` ejecuta la suite de tests y la comprobación de tipos en Alpine Linux. Al publicar un tag `v*`, el workflow de release compila la aplicación, genera `space-games-x86_64.AppImage` y lo adjunta al release de ese tag.

## Estructura

- `src/bun/`: proceso principal Bun, ventana y operaciones del backend.
- `src/mainview/`: entrada HTML, componentes React y estilos de la webview.
- `electrobun.config.ts`: entrada del proceso Bun y copia de los recursos compilados a `views/mainview/`.
- `vite.config.ts`: raíz de la interfaz, salida `dist/`, alias de Electrobun y puerto de desarrollo.
- `hutch.config.ts`: versiones y comandos del proyecto.

Consulta [la arquitectura y el contrato RPC](docs/arquitectura-electrobun.md) para conocer el flujo, los límites de seguridad y el uso del backend.
