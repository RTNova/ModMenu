# Vector Strike

Shooter 2D top-down por rondas con un **mod menu propio**. Lo hice para entender, sobre un juego mío, cómo funcionan por dentro las técnicas típicas de los cheats (aimbot, wallhack/ESP, god mode) sin tocar el juego de nadie.

Hecho con TypeScript, canvas y Vite. Sin dependencias de runtime.

## Controles

- **PC:** WASD o flechas para moverme, ratón y click (o espacio) para disparar, `M` para abrir el mod menu.
- **Móvil:** stick izquierdo para moverme, stick derecho para apuntar y disparar, botón MOD MENU arriba a la derecha.

## Qué hace cada mod (y cómo está hecho)

Todo el estado vive en `src/mods/state.ts`. El juego consulta esos flags en su flujo normal, igual que haría un cheat enganchado a un juego real.

- **Aimbot** (`src/mods/aimbot.ts`): proyecta cada enemigo a coordenadas de pantalla, se queda con los que caen dentro de un círculo FOV alrededor de la mira (y con línea de visión, salvo "through walls"), elige el más cercano a la mira y gira el ángulo con interpolación angular. `smoothing` va de snap instantáneo a movimiento "legit". El **triggerbot** solo dispara cuando el error angular es casi cero.
- **ESP / wallhack** (`src/mods/esp.ts`): dibuja por encima de la niebla de guerra cajas, líneas hasta el jugador, barras de vida y distancia de todos los enemigos, aunque estén detrás de un muro. En 2D la "proyección world-to-screen" es restar la cámara.
- **God mode**: es un hook en el pipeline de daño del jugador (`src/game/game.ts`). El daño entra, se comprueba el flag y se descarta.
- **Munición infinita, disparo rápido, velocidad y one-shot**: multiplicadores y flags que se leen al disparar o al mover.

## Estructura

```
src/
  core/   input, audio, utilidades
  game/   bucle del juego, mundo, constantes
  mods/   estado del mod menu, aimbot, ESP
  ui/     el mod menu (DOM)
```

## Probarlo

```bash
npm install
npm run dev
```

`npm run build` genera la versión de producción en `dist/`.

## Notas

- Es un prototipo: la mejor puntuación no se guarda.
- Es solo educativo y sobre mi propio juego. No sirve para nada online.
