import './style.css';
import { Game } from './game/game';
import { Input } from './core/input';
import { Sfx } from './core/audio';
import { ModMenu } from './ui/modmenu';
import { mods } from './mods/state';

const stage = document.getElementById('stage') as HTMLDivElement;
const canvas = document.getElementById('canvas') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLDivElement;
const ctx = canvas.getContext('2d')!;

const input = new Input(canvas);
const sfx = new Sfx();
const game = new Game(input, sfx);
const menu = new ModMenu(ui, game);
window.setInterval(() => menu.sync(), 200);

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  game.viewport.w = w;
  game.viewport.h = h;
}
resize();
new ResizeObserver(resize).observe(stage);

let last = performance.now();
function frame(now: number) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  sfx.enabled = mods.misc.sound;
  game.update(dt);
  game.render(ctx);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
