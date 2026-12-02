import { Input } from '../core/input';
import { Sfx } from '../core/audio';
import { Vec, clamp, dist, rand, angleDiff } from '../core/utils';
import { World } from './world';
import { PLAYER, ENEMY_STATS, ENEMY_BULLET, MAX_ENEMIES_ALIVE } from './constants';
import { mods } from '../mods/state';
import { applyAimbot } from '../mods/aimbot';
import { drawEsp } from '../mods/esp';

export type EnemyKind = keyof typeof ENEMY_STATS;

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  speed: number;
  dmg: number;
  score: number;
  color: string;
  fireCd: number;
  touchCd: number;
  lastSeen: Vec | null;
  strafe: number;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  friendly: boolean;
  dmg: number;
  r: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface Floater {
  x: number;
  y: number;
  life: number;
  text: string;
  color: string;
}

interface Player {
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  ammo: number;
  reloading: boolean;
  reloadT: number;
  fireCd: number;
  aim: number;
  hurtT: number;
  godFlashT: number;
}

type WaveState = 'break' | 'active';

let nextEnemyId = 1;

/** localStorage puede no existir (sandbox): mejor puntuacion opcional. */
function loadBestScore(): number {
  try {
    return Number(localStorage.getItem('vs-best') ?? '0');
  } catch {
    return 0;
  }
}

function saveBestScore(v: number): void {
  try {
    localStorage.setItem('vs-best', String(v));
  } catch {
    /* sin persistencia */
  }
}

export class Game {
  readonly world = new World();
  player!: Player;
  enemies: Enemy[] = [];
  bullets: Bullet[] = [];
  particles: Particle[] = [];
  floaters: Floater[] = [];
  killfeed: { text: string; ttl: number }[] = [];

  cam = { x: 0, y: 0 };
  /** Tamano del area de juego en px CSS; lo fija el contenedor. */
  viewport = { w: 390, h: 600 };
  shake = 0;
  wave = 0;
  waveState: WaveState = 'break';
  breakT = 2;
  kills = 0;
  score = 0;
  best = 0;
  gameOver = false;
  banner = { text: '', ttl: 0 };
  hitMarkerT = 0;
  crosshair = { x: 0, y: 0 }; // mundo
  lockedTarget: Enemy | null = null;
  fps = 0;
  vw = window.innerWidth;
  vh = window.innerHeight;
  private fpsAcc = 0;
  private fpsFrames = 0;
  private time = 0;

  constructor(
    readonly input: Input,
    readonly sfx: Sfx
  ) {
    this.best = loadBestScore();
    this.reset();
  }

  reset(): void {
    const start = this.world.randomFloorSpotAwayFrom(this.world.w / 2, this.world.h / 2, 0);
    this.player = {
      x: start.x,
      y: start.y,
      r: PLAYER.radius,
      hp: PLAYER.hp,
      maxHp: PLAYER.hp,
      ammo: PLAYER.magazine,
      reloading: false,
      reloadT: 0,
      fireCd: 0,
      aim: 0,
      hurtT: 0,
      godFlashT: 0
    };
    this.enemies = [];
    this.bullets = [];
    this.particles = [];
    this.floaters = [];
    this.killfeed = [];
    this.wave = 0;
    this.waveState = 'break';
    this.breakT = 2;
    this.kills = 0;
    this.score = 0;
    this.gameOver = false;
    this.banner = { text: 'SOBREVIVE A LAS RONDAS', ttl: 2.2 };
    this.lockedTarget = null;
  }

  // ------------------------------------------------------------ update

  update(dt: number): void {
    this.time += dt;
    this.fpsAcc += dt;
    this.fpsFrames++;
    if (this.fpsAcc >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAcc);
      this.fpsAcc = 0;
      this.fpsFrames = 0;
    }

    if (this.input.wasPressed('m')) mods.menuOpen = !mods.menuOpen;

    if (this.gameOver) {
      if (
        this.input.wasPressed('r') ||
        this.input.wasPressed(' ') ||
        this.input.wasPressed('enter') ||
        this.input.wasTap()
      ) {
        this.reset();
      }
      this.updateFx(dt);
      this.input.endFrame();
      return;
    }

    const p = this.player;
    const speedMult = mods.playerMods.speed;

    // movimiento
    const ax = this.input.moveAxis();
    this.world.moveCircle(p, p.r, ax.x * PLAYER.speed * speedMult * dt, ax.y * PLAYER.speed * speedMult * dt);

    // apuntado
    if (this.input.aimStick.active) {
      p.aim = Math.atan2(this.input.aimStick.dy, this.input.aimStick.dx);
      this.crosshair.x = p.x + Math.cos(p.aim) * 170;
      this.crosshair.y = p.y + Math.sin(p.aim) * 170;
    } else if (!this.input.usingTouch && this.input.hasMousePos) {
      const wx = this.input.mouse.x + this.cam.x;
      const wy = this.input.mouse.y + this.cam.y;
      p.aim = Math.atan2(wy - p.y, wx - p.x);
      this.crosshair.x = wx;
      this.crosshair.y = wy;
    } else {
      this.crosshair.x = p.x + Math.cos(p.aim) * 170;
      this.crosshair.y = p.y + Math.sin(p.aim) * 170;
    }

    // aimbot (actua despues de la entrada normal, como un cheat real)
    const botFire = applyAimbot(this, dt);

    // disparo
    p.fireCd -= dt;
    const wantFire = this.input.firing || botFire;
    if (wantFire) this.tryFire();

    // recarga
    if (this.input.wasPressed('r')) this.startReload();
    if (p.reloading) {
      p.reloadT -= dt;
      if (p.reloadT <= 0) {
        p.reloading = false;
        p.ammo = PLAYER.magazine;
      }
    }

    // rondas
    this.updateWaves(dt);

    // entidades
    for (const e of this.enemies) this.updateEnemy(e, dt);
    this.separateEnemies();
    this.updateBullets(dt);
    this.updateFx(dt);

    p.hurtT = Math.max(0, p.hurtT - dt);
    p.godFlashT = Math.max(0, p.godFlashT - dt);
    this.hitMarkerT = Math.max(0, this.hitMarkerT - dt);
    this.shake = Math.max(0, this.shake - dt * 30);

    this.input.endFrame();
  }

  private tryFire(): void {
    const p = this.player;
    if (p.reloading || p.fireCd > 0) return;
    if (p.ammo <= 0) {
      this.startReload();
      return;
    }
    const rate = mods.playerMods.rapidFire ? PLAYER.fireRate * 1.9 : PLAYER.fireRate;
    p.fireCd = 1 / rate;
    if (!mods.playerMods.infAmmo) p.ammo--;

    const spread = rand(-PLAYER.spread, PLAYER.spread);
    const a = p.aim + spread;
    const mx = p.x + Math.cos(a) * (p.r + 8);
    const my = p.y + Math.sin(a) * (p.r + 8);
    this.bullets.push({
      x: mx,
      y: my,
      vx: Math.cos(a) * PLAYER.bulletSpeed,
      vy: Math.sin(a) * PLAYER.bulletSpeed,
      life: 1.1,
      friendly: true,
      dmg: mods.playerMods.oneShot ? 9999 : PLAYER.bulletDamage,
      r: 3
    });
    this.shake = Math.min(this.shake + 1.6, 6);
    this.sfx.shoot();
    this.burst(mx, my, 3, '#ffd76b', 120, 0.12);
  }

  startReload(): void {
    const p = this.player;
    if (p.reloading || p.ammo === PLAYER.magazine) return;
    p.reloading = true;
    p.reloadT = PLAYER.reloadTime;
    this.sfx.reload();
  }

  /**
   * Pipeline de dano al jugador. El god mode es un hook aqui:
   * el dano llega pero se anula antes de restar vida.
   */
  damagePlayer(amount: number): void {
    const p = this.player;
    if (mods.playerMods.god) {
      p.godFlashT = 0.25;
      this.burst(p.x, p.y, 4, '#54ffe0', 90, 0.2);
      return;
    }
    p.hp -= amount;
    p.hurtT = 0.4;
    this.shake = Math.min(this.shake + 5, 10);
    this.sfx.hurt();
    this.burst(p.x, p.y, 8, '#ff5b5b', 160, 0.35);
    if (p.hp <= 0) {
      p.hp = 0;
      this.gameOver = true;
      this.best = Math.max(this.best, this.score);
      saveBestScore(this.best);
      this.sfx.gameOver();
    }
  }

  private updateWaves(dt: number): void {
    if (this.waveState === 'break') {
      this.breakT -= dt;
      if (this.breakT <= 0) {
        this.wave++;
        this.waveState = 'active';
        this.spawnWave();
        this.banner = { text: `RONDA ${this.wave}`, ttl: 1.8 };
        this.sfx.wave();
      }
    } else if (this.enemies.length === 0) {
      const bonus = 200 + this.wave * 50;
      this.score += bonus;
      this.killfeedAdd(`Ronda ${this.wave} superada  +${bonus}`);
      this.waveState = 'break';
      this.breakT = 3.5;
    }
  }

  private spawnWave(): void {
    const total = Math.min(3 + this.wave * 2, MAX_ENEMIES_ALIVE);
    const hpScale = 1 + (this.wave - 1) * 0.08;
    for (let i = 0; i < total; i++) {
      let kind: EnemyKind = 'chaser';
      const roll = Math.random();
      if (this.wave >= 4 && roll < 0.14) kind = 'tank';
      else if (this.wave >= 2 && roll < 0.45) kind = 'shooter';
      const st = ENEMY_STATS[kind];
      const spot = this.world.randomFloorSpotAwayFrom(this.player.x, this.player.y, 380);
      this.enemies.push({
        id: nextEnemyId++,
        kind,
        x: spot.x,
        y: spot.y,
        r: st.radius,
        hp: Math.round(st.hp * hpScale),
        maxHp: Math.round(st.hp * hpScale),
        speed: st.speed * rand(0.9, 1.1),
        dmg: st.damage,
        score: st.score,
        color: st.color,
        fireCd: rand(0.6, 1.6),
        touchCd: 0,
        lastSeen: null,
        strafe: rand(-1, 1)
      });
      this.burst(spot.x, spot.y, 10, st.color, 120, 0.4);
    }
  }

  private updateEnemy(e: Enemy, dt: number): void {
    const p = this.player;
    const d = dist(e.x, e.y, p.x, p.y);
    // El enemigo solo "ve" al jugador con linea de vision, igual que el jugador sin wallhack.
    const sees = d < 640 && this.world.los(e.x, e.y, p.x, p.y);
    if (sees) e.lastSeen = { x: p.x, y: p.y };

    e.fireCd -= dt;
    e.touchCd -= dt;

    if (e.kind === 'shooter') {
      if (sees) {
        let mx = 0;
        let my = 0;
        if (d > 250) {
          mx = (p.x - e.x) / d;
          my = (p.y - e.y) / d;
        } else if (d < 170) {
          mx = (e.x - p.x) / d;
          my = (e.y - p.y) / d;
        } else {
          mx = (-(p.y - e.y) / d) * e.strafe;
          my = ((p.x - e.x) / d) * e.strafe;
        }
        this.world.moveCircle(e, e.r, mx * e.speed * dt, my * e.speed * dt);
        if (e.fireCd <= 0) {
          e.fireCd = 1.5;
          const a = Math.atan2(p.y - e.y, p.x - e.x) + rand(-0.09, 0.09);
          this.bullets.push({
            x: e.x + Math.cos(a) * (e.r + 4),
            y: e.y + Math.sin(a) * (e.r + 4),
            vx: Math.cos(a) * ENEMY_BULLET.speed,
            vy: Math.sin(a) * ENEMY_BULLET.speed,
            life: 2.4,
            friendly: false,
            dmg: ENEMY_BULLET.damage,
            r: ENEMY_BULLET.radius
          });
          this.sfx.enemyShoot();
        }
      } else if (e.lastSeen) {
        this.seekLastSeen(e, dt);
      }
    } else {
      // chaser / tank
      if (sees || e.lastSeen) {
        this.seekLastSeen(e, dt, sees ? { x: p.x, y: p.y } : null);
      }
      if (d < e.r + p.r + 3 && e.touchCd <= 0) {
        e.touchCd = 0.8;
        this.damagePlayer(e.dmg);
      }
    }
  }

  private seekLastSeen(e: Enemy, dt: number, override: Vec | null = null): void {
    const target = override ?? e.lastSeen;
    if (!target) return;
    const d = dist(e.x, e.y, target.x, target.y);
    if (d < 12) {
      if (!override) e.lastSeen = null;
      return;
    }
    const mx = (target.x - e.x) / d;
    const my = (target.y - e.y) / d;
    this.world.moveCircle(e, e.r, mx * e.speed * dt, my * e.speed * dt);
  }

  private separateEnemies(): void {
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = a.r + b.r;
        if (d > 0 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          this.world.moveCircle(a, a.r, -nx * push, -ny * push);
          this.world.moveCircle(b, b.r, nx * push, ny * push);
        }
      }
    }
  }

  private updateBullets(dt: number): void {
    const p = this.player;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || this.world.isWallAt(b.x, b.y)) {
        this.burst(b.x, b.y, 3, '#8a94a8', 70, 0.18);
        this.bullets.splice(i, 1);
        continue;
      }
      if (b.friendly) {
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          if (dist(b.x, b.y, e.x, e.y) > e.r + b.r) continue;
          e.hp -= b.dmg;
          this.hitMarkerT = 0.12;
          this.sfx.hit();
          this.burst(b.x, b.y, 5, e.color, 130, 0.25);
          this.bullets.splice(i, 1);
          if (e.hp <= 0) this.killEnemy(j);
          break;
        }
      } else if (dist(b.x, b.y, p.x, p.y) < p.r + b.r) {
        this.bullets.splice(i, 1);
        this.damagePlayer(b.dmg);
      }
    }
  }

  private killEnemy(index: number): void {
    const e = this.enemies[index];
    this.enemies.splice(index, 1);
    this.kills++;
    this.score += e.score;
    this.floaters.push({
      x: e.x,
      y: e.y - e.r,
      life: 0.8,
      text: `+${e.score}`,
      color: '#ffe08a'
    });
    this.burst(e.x, e.y, 16, e.color, 200, 0.5);
    this.killfeedAdd(`${this.kindName(e.kind)} eliminado`);
    this.sfx.enemyDie();
  }

  private kindName(kind: EnemyKind): string {
    return kind === 'chaser' ? 'Perseguidor' : kind === 'shooter' ? 'Tirador' : 'Tanque';
  }

  killfeedAdd(text: string): void {
    this.killfeed.unshift({ text, ttl: 3.5 });
    if (this.killfeed.length > 5) this.killfeed.pop();
  }

  private burst(x: number, y: number, n: number, color: string, speed: number, life: number): void {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(speed * 0.3, speed);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: rand(life * 0.5, life),
        maxLife: life,
        color,
        size: rand(1.5, 3.5)
      });
    }
  }

  private updateFx(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.92;
      pt.vy *= 0.92;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.y -= 40 * dt;
      f.life -= dt;
      if (f.life <= 0) this.floaters.splice(i, 1);
    }
    for (let i = this.killfeed.length - 1; i >= 0; i--) {
      this.killfeed[i].ttl -= dt;
      if (this.killfeed[i].ttl <= 0) this.killfeed.splice(i, 1);
    }
    this.banner.ttl = Math.max(0, this.banner.ttl - dt);
  }

  /** Visibilidad normal (sin wallhack): cerca y con linea de vision. */
  isVisible(e: Enemy): boolean {
    const p = this.player;
    return dist(e.x, e.y, p.x, p.y) <= PLAYER.vision + e.r && this.world.los(p.x, p.y, e.x, e.y);
  }

  // ------------------------------------------------------------ render

  render(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    this.vw = this.viewport.w;
    this.vh = this.viewport.h;

    // camara
    const shx = this.shake > 0 ? rand(-this.shake, this.shake) : 0;
    const shy = this.shake > 0 ? rand(-this.shake, this.shake) : 0;
    this.cam.x = clamp(p.x - this.vw / 2 + shx, 0, Math.max(0, this.world.w - this.vw));
    this.cam.y = clamp(p.y - this.vh / 2 + shy, 0, Math.max(0, this.world.h - this.vh));

    ctx.fillStyle = '#0a0c0a';
    ctx.fillRect(0, 0, this.vw, this.vh);
    this.world.render(ctx, this.cam.x, this.cam.y, this.vw, this.vh);

    // balas
    for (const b of this.bullets) {
      const sx = b.x - this.cam.x;
      const sy = b.y - this.cam.y;
      ctx.strokeStyle = b.friendly ? '#ffe9a8' : '#ff7d6b';
      ctx.lineWidth = b.friendly ? 2 : 3;
      ctx.beginPath();
      ctx.moveTo(sx - b.vx * 0.014, sy - b.vy * 0.014);
      ctx.lineTo(sx, sy);
      ctx.stroke();
    }

    // enemigos visibles
    for (const e of this.enemies) {
      if (!this.isVisible(e)) continue;
      this.drawEnemy(ctx, e);
    }

    this.drawPlayer(ctx);

    // particulas y numeros
    for (const pt of this.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - this.cam.x - pt.size / 2, pt.y - this.cam.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    for (const f of this.floaters) {
      ctx.globalAlpha = clamp(f.life / 0.8, 0, 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x - this.cam.x, f.y - this.cam.y);
    }
    ctx.globalAlpha = 1;

    this.drawFog(ctx);

    // ESP / wallhack por encima de la niebla, como un overlay real
    drawEsp(ctx, this);

    this.drawHud(ctx);
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy): void {
    const sx = e.x - this.cam.x;
    const sy = e.y - this.cam.y;
    ctx.fillStyle = e.color;
    ctx.beginPath();
    ctx.arc(sx, sy, e.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.arc(sx, sy, e.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    if (e.hp < e.maxHp) {
      const w = e.r * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(sx - e.r, sy - e.r - 8, w, 4);
      ctx.fillStyle = '#7dff6b';
      ctx.fillRect(sx - e.r, sy - e.r - 8, (w * e.hp) / e.maxHp, 4);
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    const sx = p.x - this.cam.x;
    const sy = p.y - this.cam.y;

    // arma
    ctx.strokeStyle = '#dfe7ff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(p.aim) * (p.r + 12), sy + Math.sin(p.aim) * (p.r + 12));
    ctx.stroke();

    ctx.fillStyle = '#6ea8ff';
    ctx.beginPath();
    ctx.arc(sx, sy, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#bcd3ff';
    ctx.beginPath();
    ctx.arc(sx, sy, p.r * 0.5, 0, Math.PI * 2);
    ctx.fill();

    // anillo de god mode
    if (mods.playerMods.god) {
      ctx.strokeStyle = p.godFlashT > 0 ? '#bafff2' : 'rgba(84,255,224,0.8)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(sx, sy, p.r + 7, this.time * 2, this.time * 2 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // arco de recarga
    if (p.reloading) {
      const t = 1 - p.reloadT / PLAYER.reloadTime;
      ctx.strokeStyle = '#ffd76b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx, sy, p.r + 11, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2);
      ctx.stroke();
    }
  }

  /** Niebla de guerra: oscuridad fuera del radio de vision del jugador. */
  private drawFog(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    const sx = p.x - this.cam.x;
    const sy = p.y - this.cam.y;
    const g = ctx.createRadialGradient(sx, sy, PLAYER.vision * 0.35, sx, sy, PLAYER.vision);
    g.addColorStop(0, 'rgba(4,5,9,0)');
    g.addColorStop(1, 'rgba(4,5,9,0.82)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.vw, this.vh);
  }

  private drawHud(ctx: CanvasRenderingContext2D): void {
    const p = this.player;

    // barra de vida
    const hw = Math.min(220, this.vw * 0.42);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(14, this.vh - 44, hw, 16);
    ctx.fillStyle = p.hp > 35 ? '#6bff8a' : '#ff5b5b';
    ctx.fillRect(14, this.vh - 44, (hw * p.hp) / p.maxHp, 16);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(14, this.vh - 44, hw, 16);
    ctx.fillStyle = '#e8f0ff';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.ceil(p.hp)} / ${p.maxHp}`, 18, this.vh - 32);

    // municion
    ctx.textAlign = 'right';
    ctx.font = 'bold 20px monospace';
    ctx.fillStyle = p.ammo === 0 ? '#ff5b5b' : '#e8f0ff';
    const ammoText = mods.playerMods.infAmmo ? `${p.ammo} / ∞` : `${p.ammo} / ${PLAYER.magazine}`;
    ctx.fillText(p.reloading ? 'RECARGANDO' : ammoText, this.vw - 16, this.vh - 30);

    // info de ronda
    ctx.textAlign = 'left';
    ctx.font = 'bold 14px monospace';
    ctx.fillStyle = '#e8f0ff';
    ctx.fillText(`RONDA ${Math.max(1, this.wave)}`, 14, 26);
    ctx.font = '12px monospace';
    ctx.fillStyle = '#9fb0cc';
    ctx.fillText(`Kills ${this.kills}   Puntos ${this.score}`, 14, 44);

    if (mods.misc.showFps) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7dff6b';
      ctx.font = '11px monospace';
      ctx.fillText(`${this.fps} FPS`, this.vw / 2, 18);
    }

    // killfeed
    ctx.textAlign = 'right';
    ctx.font = '11px monospace';
    this.killfeed.forEach((k, i) => {
      ctx.globalAlpha = clamp(k.ttl, 0, 1);
      ctx.fillStyle = '#c8d4ea';
      ctx.fillText(k.text, this.vw - 14, 64 + i * 16);
    });
    ctx.globalAlpha = 1;

    // crosshair + FOV del aimbot
    const cx = this.crosshair.x - this.cam.x;
    const cy = this.crosshair.y - this.cam.y;
    if (mods.aimbot.enabled && mods.aimbot.showFov) {
      ctx.strokeStyle = 'rgba(124,255,107,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, mods.aimbot.fov, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = this.lockedTarget ? '#ff4d4d' : '#e8f0ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy);
    ctx.lineTo(cx - 5, cy);
    ctx.moveTo(cx + 5, cy);
    ctx.lineTo(cx + 14, cy);
    ctx.moveTo(cx, cy - 14);
    ctx.lineTo(cx, cy - 5);
    ctx.moveTo(cx, cy + 5);
    ctx.lineTo(cx, cy + 14);
    ctx.stroke();
    if (this.hitMarkerT > 0) {
      ctx.strokeStyle = '#ffd76b';
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy - 7);
      ctx.lineTo(cx + 7, cy + 7);
      ctx.moveTo(cx + 7, cy - 7);
      ctx.lineTo(cx - 7, cy + 7);
      ctx.stroke();
    }

    // vineta de dano
    if (p.hurtT > 0) {
      ctx.fillStyle = `rgba(255,40,40,${p.hurtT * 0.35})`;
      ctx.fillRect(0, 0, this.vw, this.vh);
    }
    if (p.hp <= 35 && !this.gameOver) {
      const pulse = (Math.sin(this.time * 6) + 1) / 2;
      ctx.strokeStyle = `rgba(255,60,60,${0.25 + pulse * 0.3})`;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, this.vw - 6, this.vh - 6);
    }

    // banner de ronda
    if (this.banner.ttl > 0) {
      ctx.globalAlpha = clamp(this.banner.ttl, 0, 1);
      ctx.textAlign = 'center';
      ctx.font = 'bold 34px monospace';
      ctx.fillStyle = '#e8f0ff';
      ctx.fillText(this.banner.text, this.vw / 2, this.vh * 0.3);
      ctx.globalAlpha = 1;
    }

    // sticks tactiles
    if (this.input.usingTouch) {
      for (const s of [this.input.moveStick, this.input.aimStick]) {
        if (!s.active) continue;
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.ox, s.oy, 52, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.arc(s.ox + s.dx * 52, s.oy + s.dy * 52, 20, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (this.gameOver) this.drawGameOver(ctx);
  }

  private drawGameOver(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(4,5,9,0.82)';
    ctx.fillRect(0, 0, this.vw, this.vh);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5b5b';
    ctx.font = 'bold 40px monospace';
    ctx.fillText('ELIMINADO', this.vw / 2, this.vh * 0.34);
    ctx.fillStyle = '#e8f0ff';
    ctx.font = '16px monospace';
    ctx.fillText(`Ronda ${this.wave}  ·  ${this.kills} kills  ·  ${this.score} puntos`, this.vw / 2, this.vh * 0.34 + 44);
    ctx.fillStyle = '#9fb0cc';
    ctx.font = '14px monospace';
    ctx.fillText(`Mejor puntuacion: ${this.best}`, this.vw / 2, this.vh * 0.34 + 72);
    ctx.fillStyle = '#7dff6b';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(this.input.usingTouch ? 'Toca REINTENTAR o pulsa R' : 'Pulsa R para reintentar', this.vw / 2, this.vh * 0.34 + 120);
  }

  angleToAimDiff(e: Enemy): number {
    return Math.abs(angleDiff(this.player.aim, Math.atan2(e.y - this.player.y, e.x - this.player.x)));
  }
}
