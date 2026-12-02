/**
 * Entrada unificada: teclado + raton en PC, twin-stick tactil en movil.
 * Mitad izquierda de la pantalla = stick de movimiento,
 * mitad derecha = stick de apuntado (apuntar tambien dispara).
 */
export class Input {
  readonly keys = new Set<string>();
  mouse = { x: 0, y: 0, down: false };
  moveStick = { active: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0 };
  aimStick = { active: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0 };
  usingTouch = false;
  hasMousePos = false;
  /** Toque/click consumido este frame (reinicio tras game over). */
  private tap = false;
  /** Teclas consumidas este frame (para acciones de un disparo). */
  private pressed = new Set<string>();

  constructor(private canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (!this.keys.has(k)) this.pressed.add(k);
      this.keys.add(k);
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.hasMousePos = true;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.mouse.down = true;
        this.tap = true;
      }
    });
    window.addEventListener('mouseup', () => {
      this.mouse.down = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener('touchstart', (e) => this.onTouch(e, 'start'), { passive: false });
    canvas.addEventListener('touchmove', (e) => this.onTouch(e, 'move'), { passive: false });
    canvas.addEventListener('touchend', (e) => this.onTouch(e, 'end'), { passive: false });
    canvas.addEventListener('touchcancel', (e) => this.onTouch(e, 'end'), { passive: false });
  }

  private onTouch(e: TouchEvent, phase: 'start' | 'move' | 'end'): void {
    e.preventDefault();
    this.usingTouch = true;
    if (phase === 'start') this.tap = true;
    const rect = this.canvas.getBoundingClientRect();
    const mid = rect.left + rect.width / 2;
    for (const t of Array.from(e.changedTouches)) {
      const stick = t.clientX < mid ? this.moveStick : this.aimStick;
      if (phase === 'start') {
        if (stick.active) continue;
        stick.active = true;
        stick.id = t.identifier;
        stick.ox = t.clientX;
        stick.oy = t.clientY;
        stick.dx = 0;
        stick.dy = 0;
      } else {
        if (!stick.active || stick.id !== t.identifier) continue;
        if (phase === 'move') {
          const max = 52;
          let dx = t.clientX - stick.ox;
          let dy = t.clientY - stick.oy;
          const len = Math.hypot(dx, dy);
          if (len > max) {
            dx = (dx / len) * max;
            dy = (dy / len) * max;
          }
          stick.dx = dx / max;
          stick.dy = dy / max;
        } else {
          stick.active = false;
          stick.id = -1;
          stick.dx = 0;
          stick.dy = 0;
        }
      }
    }
  }

  /** Direccion de movimiento normalizada (-1..1 por eje). */
  moveAxis(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    if (this.moveStick.active) {
      x = this.moveStick.dx;
      y = this.moveStick.dy;
    }
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  get firing(): boolean {
    return this.mouse.down || this.keys.has(' ') || this.aimStick.active;
  }

  wasPressed(key: string): boolean {
    return this.pressed.has(key);
  }

  wasTap(): boolean {
    return this.tap;
  }

  endFrame(): void {
    this.pressed.clear();
    this.tap = false;
  }
}
