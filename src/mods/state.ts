/**
 * Estado del mod menu. Es la "configuracion del cheat":
 * el juego consulta estos flags en su pipeline normal
 * (render para el ESP, apuntado para el aimbot, dano para god mode).
 */
export interface ModSettings {
  menuOpen: boolean;
  aimbot: {
    enabled: boolean;
    /** 0 = snap instantaneo, 0.95 = muy suave (legit). */
    smoothing: number;
    /** Radio del circulo FOV en px de pantalla. */
    fov: number;
    showFov: boolean;
    /** Dispara solo cuando la mira esta sobre el objetivo. */
    triggerbot: boolean;
    /** Fija objetivos a traves de los muros. */
    throughWalls: boolean;
  };
  esp: {
    /** Wallhack: revela enemigos sin linea de vision. */
    enabled: boolean;
    boxes: boolean;
    lines: boolean;
    health: boolean;
    distance: boolean;
  };
  playerMods: {
    god: boolean;
    infAmmo: boolean;
    rapidFire: boolean;
    speed: number;
    oneShot: boolean;
  };
  misc: {
    showFps: boolean;
    sound: boolean;
  };
}

export const mods: ModSettings = {
  menuOpen: false,
  aimbot: {
    enabled: false,
    smoothing: 0.35,
    fov: 220,
    showFov: true,
    triggerbot: false,
    throughWalls: false
  },
  esp: {
    enabled: false,
    boxes: true,
    lines: true,
    health: true,
    distance: true
  },
  playerMods: {
    god: false,
    infAmmo: false,
    rapidFire: false,
    speed: 1,
    oneShot: false
  },
  misc: {
    showFps: true,
    sound: true
  }
};
