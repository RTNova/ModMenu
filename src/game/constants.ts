export const PLAYER = {
  radius: 14,
  hp: 100,
  speed: 230,
  fireRate: 7.5, // disparos por segundo
  magazine: 30,
  reloadTime: 1.2,
  bulletSpeed: 760,
  bulletDamage: 34,
  spread: 0.045, // radianes
  vision: 300 // radio de vision (niebla de guerra)
};

export const ENEMY_STATS = {
  chaser: { hp: 68, speed: 118, radius: 13, damage: 12, score: 100, color: '#ff4d4d' },
  shooter: { hp: 46, speed: 96, radius: 12, damage: 8, score: 150, color: '#ffa53d' },
  tank: { hp: 260, speed: 62, radius: 20, damage: 22, score: 300, color: '#c86bff' }
} as const;

export const ENEMY_BULLET = {
  speed: 330,
  radius: 4,
  damage: 8
};

export const MAX_ENEMIES_ALIVE = 26;
