import { dist, angleLerp, angleDiff } from '../core/utils';
import { mods } from './state';
import type { Game, Enemy } from '../game/game';

/**
 * Aimbot: seleccion de objetivo + rotacion suave de la mira.
 *
 * Como funciona (la version educativa):
 * 1. Se proyecta cada enemigo a coordenadas de pantalla.
 * 2. Solo son candidatos los que caen dentro del circulo FOV alrededor
 *    del crosshair (y, salvo "through walls", con linea de vision).
 * 3. Se elige el mas cercano al crosshair y se rota el angulo de la mira
 *    hacia el con interpolacion angular: smoothing 0 = snap, alto = "legit".
 * 4. Triggerbot: dispara solo cuando el error angular es casi cero.
 *
 * Devuelve true si este frame quiere disparar.
 */
export function applyAimbot(game: Game, dt: number): boolean {
  const cfg = mods.aimbot;
  game.lockedTarget = null;
  if (!cfg.enabled || game.gameOver) return false;

  const p = game.player;
  const crossX = game.crosshair.x - game.cam.x;
  const crossY = game.crosshair.y - game.cam.y;

  let best: Enemy | null = null;
  let bestScore = Infinity;

  for (const e of game.enemies) {
    const sx = e.x - game.cam.x;
    const sy = e.y - game.cam.y;
    const dScreen = dist(sx, sy, crossX, crossY);
    if (dScreen > cfg.fov) continue;
    if (!cfg.throughWalls && !game.world.los(p.x, p.y, e.x, e.y)) continue;
    const score = dScreen + dist(p.x, p.y, e.x, e.y) * 0.15;
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }

  if (!best) return false;
  game.lockedTarget = best;

  const targetAngle = Math.atan2(best.y - p.y, best.x - p.x);
  const t = Math.min(1, (1 - cfg.smoothing) * dt * 60);
  p.aim = angleLerp(p.aim, targetAngle, t);

  if (cfg.triggerbot) {
    return Math.abs(angleDiff(p.aim, targetAngle)) < 0.05;
  }
  return false;
}
