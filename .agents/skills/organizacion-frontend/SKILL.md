---
name: organizacion-frontend
description: Organiza la interfaz React de spaceGame en componentes, hooks y módulos pequeños, usando Tailwind CSS para estilos.
---

# Organización del frontend

Usa esta guía al crear o modificar la interfaz React de spaceGame.

- Guarda los componentes reutilizables y las secciones de la interfaz en `src/mainview/components/`. El aside de la biblioteca pertenece allí.
- Guarda los hooks personalizados en `src/mainview/hooks/`. Cada hook debe concentrar una responsabilidad de estado o integración.
- Mantén `App.tsx` como punto de composición. Extrae funciones y tipos compartidos cuando eviten dependencias entre componentes.
- Usa las utilidades de Tailwind CSS para estructura, espaciado, color y estados. Reserva CSS para reglas que realmente lo necesiten, como selectores especiales, animaciones o compatibilidad.
- Conserva HTML semántico, accesibilidad por teclado y el aspecto blanco y negro. La selección de candidatos puede usar verde translúcido y un indicador visible.
- No agregues datos ficticios ni fuentes remotas. El backend local y el contrato RPC siguen siendo la fuente de datos.
- Comprueba los cambios con `hutch pm exec -- tsc --noEmit` y `hutch pm exec -- vite build`. Prueba el flujo de escritorio cuando el entorno lo permita.
