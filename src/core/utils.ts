export const TAU = Math.PI * 2;

export interface Vec {
  x: number;
  y: number;
}

export const clamp = (v: number, a: number, b: number): number =>
  v < a ? a : v > b ? b : v;

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const dist = (x1: number, y1: number, x2: number, y2: number): number =>
  Math.hypot(x2 - x1, y2 - y1);

export const rand = (a: number, b: number): number => a + Math.random() * (b - a);

export const randInt = (a: number, b: number): number => Math.floor(rand(a, b + 1));

/** Signed shortest difference between two angles, in (-PI, PI]. */
export function angleDiff(from: number, to: number): number {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

/** Rotate `from` towards `to` by factor t (0..1) along the shortest arc. */
export function angleLerp(from: number, to: number, t: number): number {
  return from + angleDiff(from, to) * t;
}
