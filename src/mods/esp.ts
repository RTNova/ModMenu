import { dist } from '../core/utils';
import { mods } from './state';
import type { Game } from '../game/game';

/**
 * ESP / wallhack: overlay de informacion sobre todos los enemigos,
 * incluidos los que estan fuera de la vision o detras de muros.
 *
 * Es el equivalente 2D del ESP de los cheats 3D: en vez de
 * world-to-screen con matrices de proyeccion, aqui la "proyeccion"
 * es restar la camara. Cajas, snaplines, barras de vida y distancia
 * se dibujan por encima de la niebla de guerra.
 */
export function drawEsp(ctx: CanvasRenderingContext2D, game: Game): void {
  const cfg = mods.esp;
  if (!cfg.enabled || game.gameOver) return;

  const px = game.player.x - game.cam.x;
  const py = game.player.y - game.cam.y;

  for (const e of game.enemies) {
    const sx = e.x - game.cam.x;
    const sy = e.y - game.cam.y;
    const visible = game.isVisible(e);
    const color = e.color;

    ctx.save();
    if (!visible) ctx.globalAlpha = 0.85;

    if (cfg.lines) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.globalAlpha = visible ? 0.25 : 0.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      ctx.globalAlpha = visible ? 1 : 0.85;
    }

    if (cfg.boxes) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(sx - e.r - 3, sy - e.r - 3, (e.r + 3) * 2, (e.r + 3) * 2);
    }

    if (cfg.health) {
      const w = (e.r + 3) * 2;
      const y = sy - e.r - 12;
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(sx - w / 2, y, w, 4);
      ctx.fillStyle = '#7dff6b';
      ctx.fillRect(sx - w / 2, y, (w * e.hp) / e.maxHp, 4);
    }

    if (cfg.distance) {
      const tiles = dist(game.player.x, game.player.y, e.x, e.y) / game.world.tile;
      ctx.font = '10px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#c8ffc8';
      ctx.fillText(`[${tiles.toFixed(1)}m]`, sx, sy + e.r + 16);
    }

    ctx.restore();
  }
}
