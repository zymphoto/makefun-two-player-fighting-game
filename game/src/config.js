// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 620 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A round lasts 60 seconds; first to 2 round wins takes the match. */
export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;

export const FIGHTER = {
  width: 56,
  height: 148,
  speed: 340,
  jumpVelocity: -980,
  gravity: 2600,
  maxHealth: 100,
};

export const PUNCH = {
  startup: 0.06, active: 0.08, recover: 0.16,
  range: 82, damage: 6, knockback: 260, hitstun: 0.28,
};

export const KICK = {
  startup: 0.12, active: 0.1, recover: 0.24,
  range: 108, damage: 11, knockback: 430, hitstun: 0.42,
};

export const BLOCK_CHIP = 1;
export const ARENA_MIN_X = 60;
export const ARENA_MAX_X = 1220;

/** The two fighters: names, colours, home sides. */
export const FIGHTERS = [
  { name: 'BLAZE', color: '#ff6b35', dark: '#c33d12', trim: '#ffd23f', accent: '#ff9e5e', homeX: 380 },
  { name: 'FROST', color: '#35c8ff', dark: '#0e6ea8', trim: '#b8f1ff', accent: '#7fe3ff', homeX: 900 },
];

export const PALETTE = {
  backdrop: '#0d0a18',
  skyTop: '#1a1033',
  skyMid: '#2b1a4d',
  skyLow: '#4a2358',
  moon: '#ffe9a8',
  buildingFar: '#241a3d',
  buildingNear: '#1a1230',
  windowLit: '#ffd23f',
  ground: '#241b33',
  groundLine: '#3d2c55',
  neonPink: '#ff2e88',
  neonCyan: '#22d3ee',
  panel: '#171226',
  text: '#f4f0ff',
  muted: '#9b93b8',
  barBack: '#2a2140',
  ko: '#ff3b30',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the match record is kept between visits (this browser only). */
export const BEST_KEY = 'neon-rumble.matches';
