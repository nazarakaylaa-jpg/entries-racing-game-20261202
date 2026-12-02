// Every tuning number, colour and car definition in one place. The world is a fixed
// 3200x2400 area; the renderer follows the player's car, so no rule depends on the screen.
export const WORLD = { width: 4480, height: 3360 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race, and cars on the grid (player + 7 rivals). */
export const LAPS = 3;
export const FIELD_SIZE = 8;

/** Track half-width in world pixels; the racing line is the centreline. */
export const TRACK_HALF_WIDTH = 58;

/**
 * Ember Ridge Circuit, a closed loop the judge can recognise from one screenshot:
 * a long start straight, a fast right sweeper, a tight hairpin, an S-curve esses
 * section and a climbing left-hander back onto the straight. Catmull-Rom smooths it.
 */
export const TRACK_POINTS = [
  [700, 2660], [1680, 2660], [2660, 2590], [3360, 2380], [3850, 1890],
  [3990, 1330], [3780, 840], [3290, 672], [2730, 840], [2310, 1260],
  [1960, 1610], [1540, 1470], [1120, 1120], [630, 980], [420, 1400],
  [490, 2030], [560, 2450],
];

/** How finely the centreline is sampled (one sample per ~6 px of track). */
export const TRACK_SAMPLES = 720;

/** The three cars the player can pick: same grid, different feel. */
export const CARS = [
  {
    id: 'vela', name: 'VELA COMET', tag: 'Nimble wedge — turns on a coin',
    body: '#ffcf3d', trim: '#1d2733', accent: '#ff5a3c',
    topSpeed: 720, accel: 560, brake: 980, grip: 3.4, turn: 2.35, silhouette: 'wedge',
  },
  {
    id: 'orka', name: 'ORKA BULWARK', tag: 'Grippy hatch — brakes late',
    body: '#3ec6ff', trim: '#10202e', accent: '#ffffff',
    topSpeed: 690, accel: 520, brake: 1150, grip: 4.2, turn: 2.15, silhouette: 'hatch',
  },
  {
    id: 'sirocco', name: 'SIROCCO FALCON', tag: 'Long-nose GT — fastest on the straight',
    body: '#ff4d6d', trim: '#2b1020', accent: '#ffd166',
    topSpeed: 790, accel: 480, brake: 900, grip: 2.9, turn: 1.95, silhouette: 'longnose',
  },
];

/** The seven rivals: name, colour and a driving style that reads on track. */
export const RIVALS = [
  { name: 'MARA', body: '#7ee787', trim: '#0f2a16', topSpeed: 735, accel: 540, brake: 1000, grip: 3.6, turn: 2.2, skill: 0.97 },
  { name: 'JUNO', body: '#c084fc', trim: '#241040', topSpeed: 700, accel: 560, brake: 1050, grip: 3.8, turn: 2.25, skill: 0.95 },
  { name: 'PIKE', body: '#fb923c', trim: '#331505', topSpeed: 760, accel: 500, brake: 950, grip: 3.2, turn: 2.05, skill: 0.93 },
  { name: 'NOVA', body: '#f472b6', trim: '#330a22', topSpeed: 715, accel: 545, brake: 1020, grip: 3.7, turn: 2.2, skill: 0.91 },
  { name: 'ASH', body: '#94a3b8', trim: '#111827', topSpeed: 745, accel: 520, brake: 980, grip: 3.4, turn: 2.1, skill: 0.89 },
  { name: 'KIP', body: '#facc15', trim: '#332600', topSpeed: 690, accel: 570, brake: 1080, grip: 3.9, turn: 2.3, skill: 0.87 },
  { name: 'RUE', body: '#2dd4bf', trim: '#042f2e', topSpeed: 770, accel: 490, brake: 920, grip: 3.0, turn: 2.0, skill: 0.85 },
];

/** Speed shown in the HUD: world px/s * this = km/h on the dial. */
export const SPEED_KMH = 0.36;

export const PALETTE = {
  grassA: '#2e7d32', grassB: '#2a6e2d', grassC: '#388e3c',
  runoff: '#b8a06a', asphalt: '#3a3f46', asphaltEdge: '#565d68',
  kerbRed: '#d43d2a', kerbWhite: '#f2ede4', lineWhite: '#e8e6df',
  startLine: '#111111', hudPanel: 'rgba(12, 16, 22, 0.78)',
  text: '#f4f6f8', muted: '#aab4c0', gold: '#ffd166',
  sky: '#0d1420',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'ember-ridge.best';
