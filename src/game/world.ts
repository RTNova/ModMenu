import { Vec, randInt } from '../core/utils';

/**
 * Mapa del arena en ASCII: '#' = muro, '.' = suelo.
 * 24 columnas x 34 filas, pensado para pantallas en vertical.
 * Los muros bloquean movimiento, balas y linea de vision.
 */
const LAYOUT: string[] = [
  '########################',
  '#......................#',
  '#......................#',
  '#..####..........####..#',
  '#..#................#..#',
  '#..#................#..#',
  '#..#....##....##....#..#',
  '#.......##....##.......#',
  '#......................#',
  '#......................#',
  '#....#....######....#..#',
  '#....#....#.........#..#',
  '#....#....#....##......#',
  '#.........#....##....#.#',
  '#.##......#.........#..#',
  '#.##......####..#####..#',
  '#......................#',
  '#......................#',
  '#..######......###.....#',
  '#..#....#......#.#..#..#',
  '#..#....#......#.#..#..#',
  '#..#....####.###.#.....#',
  '#..#..............#....#',
  '#..#..........##.......#',
  '#.......##....##....#..#',
  '#.......##....##....#..#',
  '#......................#',
  '#......................#',
  '#....####........####..#',
  '#....#..............#..#',
  '#....#..##....##..#....#',
  '#.......##....##.......#',
  '#......................#',
  '#......................#',
  '########################'
];

export class World {
  readonly tile = 44;
  readonly cols: number;
  readonly rows: number;
  readonly w: number;
  readonly h: number;
  private readonly grid: Uint8Array;

  constructor() {
    this.rows = LAYOUT.length;
    this.cols = LAYOUT[0].length;
    this.w = this.cols * this.tile;
    this.h = this.rows * this.tile;
    this.grid = new Uint8Array(this.cols * this.rows);
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        this.grid[y * this.cols + x] = LAYOUT[y][x] === '#' ? 1 : 0;
      }
    }
  }

  isWallTile(tx: number, ty: number): boolean {
    if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) return true;
    return this.grid[ty * this.cols + tx] === 1;
  }

  isWallAt(px: number, py: number): boolean {
    return this.isWallTile(Math.floor(px / this.tile), Math.floor(py / this.tile));
  }

  /** True si un circulo en (x,y) con radio r toca algun muro. */
  circleHitsWall(x: number, y: number, r: number): boolean {
    const t = this.tile;
    const x0 = Math.floor((x - r) / t);
    const x1 = Math.floor((x + r) / t);
    const y0 = Math.floor((y - r) / t);
    const y1 = Math.floor((y + r) / t);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (!this.isWallTile(tx, ty)) continue;
        const cx = Math.max(tx * t, Math.min(x, tx * t + t));
        const cy = Math.max(ty * t, Math.min(y, ty * t + t));
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy < r * r) return true;
      }
    }
    return false;
  }

  /** Mueve un circulo con deslizamiento por ejes (X primero, luego Y). */
  moveCircle(pos: Vec, r: number, dx: number, dy: number): void {
    if (dx !== 0 && !this.circleHitsWall(pos.x + dx, pos.y, r)) pos.x += dx;
    if (dy !== 0 && !this.circleHitsWall(pos.x, pos.y + dy, r)) pos.y += dy;
  }

  /**
   * Linea de vision entre dos puntos del mundo.
   * Raycast sobre la rejilla (DDA con pasos de 1/4 de tile).
   * Es el mismo chequeo que decide si un enemigo "ve" al jugador
   * y el que el wallhack/ESP se salta.
   */
  los(x1: number, y1: number, x2: number, y2: number): boolean {
    const d = Math.hypot(x2 - x1, y2 - y1);
    if (d === 0) return true;
    const steps = Math.ceil(d / (this.tile / 4));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.isWallAt(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)) return false;
    }
    return true;
  }

  /** Punto de suelo aleatorio, a una distancia minima de (x,y). */
  randomFloorSpotAwayFrom(x: number, y: number, minD: number): Vec {
    for (let tries = 0; tries < 200; tries++) {
      const tx = randInt(1, this.cols - 2);
      const ty = randInt(1, this.rows - 2);
      if (this.isWallTile(tx, ty)) continue;
      const px = tx * this.tile + this.tile / 2;
      const py = ty * this.tile + this.tile / 2;
      if (Math.hypot(px - x, py - y) < minD) continue;
      return { x: px, y: py };
    }
    return { x: this.w / 2, y: this.h / 2 };
  }

  render(ctx: CanvasRenderingContext2D, camX: number, camY: number, vw: number, vh: number): void {
    const t = this.tile;
    const x0 = Math.max(0, Math.floor(camX / t));
    const y0 = Math.max(0, Math.floor(camY / t));
    const x1 = Math.min(this.cols - 1, Math.ceil((camX + vw) / t));
    const y1 = Math.min(this.rows - 1, Math.ceil((camY + vh) / t));

    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const sx = tx * t - camX;
        const sy = ty * t - camY;
        if (this.isWallTile(tx, ty)) {
          ctx.fillStyle = '#2a3340';
          ctx.fillRect(sx, sy, t, t);
          ctx.fillStyle = '#38455a';
          ctx.fillRect(sx, sy, t, 4);
          ctx.fillStyle = '#1a2230';
          ctx.fillRect(sx, sy + t - 4, t, 4);
        } else {
          ctx.fillStyle = (tx + ty) % 2 === 0 ? '#11151c' : '#131822';
          ctx.fillRect(sx, sy, t, t);
        }
      }
    }
  }
}
