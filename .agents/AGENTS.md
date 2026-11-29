# Convenciones del repositorio

## Ramas

Cada implementación nueva se realiza en una rama propia. Nunca se commitea ni se pushea directamente a `main`.

- `feat/<slug>`: funcionalidades nuevas.
- `fix/<slug>`: corrección de errores.
- `chore/<slug>`: mantenimiento, dependencias, CI/CD y tareas de configuración.
- `refactor/<slug>`: cambios internos sin cambio de comportamiento observable.
- `docs/<slug>`: documentación.

El slug va en minúsculas, con guiones medios y sin acentos ni espacios. Cada rama se integra mediante un pull request a `main`. El PR debe contener únicamente los cambios de esa rama y debe pasar las comprobaciones de GitHub Actions antes de fusionarse.

## Publicación

- Los tests se ejecutan automáticamente en todo PR dirigido a `main`.
- Las versiones se publican desde tags `v*` creados sobre `main`; el workflow de release adjunta el AppImage al release correspondiente.
