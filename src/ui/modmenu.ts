import { mods } from '../mods/state';
import type { Game } from '../game/game';

/**
 * Mod menu in-game: panel DOM arrastrable con secciones,
 * toggles y sliders. Se abre con M o con el boton flotante.
 */
export class ModMenu {
  private panel: HTMLDivElement;
  private body: HTMLDivElement;
  private toggleBtn: HTMLButtonElement;

  constructor(root: HTMLElement, game: Game) {
    this.toggleBtn = document.createElement('button');
    this.toggleBtn.className = 'vs-fab';
    this.toggleBtn.textContent = 'MOD MENU';
    this.toggleBtn.addEventListener('click', () => {
      mods.menuOpen = !mods.menuOpen;
      this.sync();
    });
    root.appendChild(this.toggleBtn);

    this.panel = document.createElement('div');
    this.panel.className = 'vs-menu vs-hidden';

    const header = document.createElement('div');
    header.className = 'vs-menu-header';
    header.innerHTML = '<span class="dot"></span> VECTOR STRIKE <span class="ver">mod menu v1.0</span>';
    this.panel.appendChild(header);
    this.makeDraggable(header);

    this.body = document.createElement('div');
    this.body.className = 'vs-menu-body';
    this.panel.appendChild(this.body);
    root.appendChild(this.panel);

    this.build(game);
    this.sync();
  }

  private build(game: Game): void {
    this.section('AIMBOT', (sec) => {
      this.toggle(sec, 'Aimbot', () => mods.aimbot.enabled, (v) => (mods.aimbot.enabled = v));
      this.slider(sec, 'Suavizado', 0, 0.95, 0.05, () => mods.aimbot.smoothing, (v) => (mods.aimbot.smoothing = v), (v) =>
        v === 0 ? 'snap' : v.toFixed(2)
      );
      this.slider(sec, 'FOV', 60, 500, 10, () => mods.aimbot.fov, (v) => (mods.aimbot.fov = v), (v) => `${v}px`);
      this.toggle(sec, 'Mostrar FOV', () => mods.aimbot.showFov, (v) => (mods.aimbot.showFov = v));
      this.toggle(sec, 'Triggerbot', () => mods.aimbot.triggerbot, (v) => (mods.aimbot.triggerbot = v));
      this.toggle(
        sec,
        'A traves de muros',
        () => mods.aimbot.throughWalls,
        (v) => (mods.aimbot.throughWalls = v)
      );
    });

    this.section('ESP / WALLHACK', (sec) => {
      this.toggle(sec, 'Wallhack (ESP)', () => mods.esp.enabled, (v) => (mods.esp.enabled = v));
      this.toggle(sec, 'Cajas', () => mods.esp.boxes, (v) => (mods.esp.boxes = v));
      this.toggle(sec, 'Lineas', () => mods.esp.lines, (v) => (mods.esp.lines = v));
      this.toggle(sec, 'Barras de vida', () => mods.esp.health, (v) => (mods.esp.health = v));
      this.toggle(sec, 'Distancia', () => mods.esp.distance, (v) => (mods.esp.distance = v));
    });

    this.section('JUGADOR', (sec) => {
      this.toggle(sec, 'God mode', () => mods.playerMods.god, (v) => (mods.playerMods.god = v));
      this.toggle(sec, 'Municion infinita', () => mods.playerMods.infAmmo, (v) => (mods.playerMods.infAmmo = v));
      this.toggle(sec, 'Fuego rapido', () => mods.playerMods.rapidFire, (v) => (mods.playerMods.rapidFire = v));
      this.toggle(sec, 'Un tiro, una kill', () => mods.playerMods.oneShot, (v) => (mods.playerMods.oneShot = v));
      this.slider(sec, 'Velocidad', 1, 2.5, 0.1, () => mods.playerMods.speed, (v) => (mods.playerMods.speed = v), (v) => `${v.toFixed(1)}x`);
    });

    this.section('MISC', (sec) => {
      this.toggle(sec, 'FPS', () => mods.misc.showFps, (v) => (mods.misc.showFps = v));
      this.toggle(sec, 'Sonido', () => mods.misc.sound, (v) => (mods.misc.sound = v));
      const btn = document.createElement('button');
      btn.className = 'vs-btn';
      btn.textContent = 'Reiniciar partida';
      btn.addEventListener('click', () => game.reset());
      sec.appendChild(btn);
    });
  }

  private section(title: string, fill: (sec: HTMLDivElement) => void): void {
    const wrap = document.createElement('div');
    wrap.className = 'vs-sec';
    const h = document.createElement('div');
    h.className = 'vs-sec-title';
    h.textContent = title;
    h.addEventListener('click', () => wrap.classList.toggle('collapsed'));
    const content = document.createElement('div');
    content.className = 'vs-sec-content';
    wrap.appendChild(h);
    wrap.appendChild(content);
    fill(content);
    this.body.appendChild(wrap);
  }

  private toggle(
    parent: HTMLElement,
    label: string,
    get: () => boolean,
    set: (v: boolean) => void
  ): void {
    const row = document.createElement('label');
    row.className = 'vs-row';
    const span = document.createElement('span');
    span.textContent = label;
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = get();
    input.addEventListener('change', () => set(input.checked));
    row.appendChild(span);
    row.appendChild(input);
    parent.appendChild(row);
  }

  private slider(
    parent: HTMLElement,
    label: string,
    min: number,
    max: number,
    step: number,
    get: () => number,
    set: (v: number) => void,
    fmt: (v: number) => string
  ): void {
    const row = document.createElement('div');
    row.className = 'vs-row vs-slider';
    const span = document.createElement('span');
    const value = document.createElement('span');
    value.className = 'vs-value';
    span.textContent = label;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(get());
    value.textContent = fmt(get());
    input.addEventListener('input', () => {
      const v = Number(input.value);
      set(v);
      value.textContent = fmt(v);
    });
    const top = document.createElement('div');
    top.className = 'vs-slider-top';
    top.appendChild(span);
    top.appendChild(value);
    row.appendChild(top);
    row.appendChild(input);
    parent.appendChild(row);
  }

  private makeDraggable(handle: HTMLElement): void {
    let drag = false;
    let offX = 0;
    let offY = 0;
    const parentRect = (): { left: number; top: number; width: number; height: number } => {
      const p = this.panel.offsetParent as HTMLElement | null;
      if (p) return p.getBoundingClientRect();
      return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    };
    const start = (x: number, y: number) => {
      drag = true;
      const rect = this.panel.getBoundingClientRect();
      offX = x - rect.left;
      offY = y - rect.top;
      this.panel.style.right = 'auto';
    };
    const move = (x: number, y: number) => {
      if (!drag) return;
      const pr = parentRect();
      this.panel.style.left = `${Math.max(0, Math.min(pr.width - 80, x - pr.left - offX))}px`;
      this.panel.style.top = `${Math.max(0, Math.min(pr.height - 40, y - pr.top - offY))}px`;
    };
    handle.addEventListener('mousedown', (e) => start(e.clientX, e.clientY));
    window.addEventListener('mousemove', (e) => move(e.clientX, e.clientY));
    window.addEventListener('mouseup', () => (drag = false));
    handle.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      start(t.clientX, t.clientY);
      e.stopPropagation();
    });
    handle.addEventListener('touchmove', (e) => {
      const t = e.touches[0];
      move(t.clientX, t.clientY);
      e.stopPropagation();
    });
    handle.addEventListener('touchend', () => (drag = false));
  }

  sync(): void {
    this.panel.classList.toggle('vs-hidden', !mods.menuOpen);
    this.toggleBtn.textContent = mods.menuOpen ? 'CERRAR' : 'MOD MENU';
  }
}
