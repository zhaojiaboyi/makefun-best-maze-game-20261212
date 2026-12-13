// Lantern Deep — shared constants: board geometry, palette, level curve.
// Every other module reads its numbers from here so tuning lives in one place.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const HUD_H = 92;          // top strip: title, timer, steps, oil, keys, gems
export const MAP_W = 300;         // right-hand atlas column width
export const BOARD_X = 24;
export const BOARD_Y = HUD_H + 16;
export const BOARD_W = VIEW_W - MAP_W - BOARD_X - 36;
export const BOARD_H = VIEW_H - BOARD_Y - 24;

export const COLORS = {
  ink: '#0b0e1a',
  panel: '#141a2e',
  panelEdge: '#2a3358',
  floor: '#232c4a',
  floorSeen: '#1a2140',
  floorTrail: '#31406e',
  wall: '#4a5a94',
  wallTop: '#7286c4',
  wallDark: '#2c3763',
  fog: '#070a16',
  gold: '#ffc857',
  ember: '#ff8a3d',
  exit: '#3dffb0',
  exitDeep: '#0d7a52',
  key: '#ffd94d',
  gem: '#5ee7ff',
  flask: '#ff7d9c',
  chalk: '#f2f4ff',
  text: '#eef1ff',
  dim: '#9aa7d4',
  danger: '#ff5d6c',
  hero: '#ffe9b8',
  heroCloak: '#e4572e',
};

export const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
export const FONT_BIG = `800 44px ${FONT}`;
export const FONT_TITLE = `800 30px ${FONT}`;
export const FONT_HUD = `700 21px ${FONT}`;
export const FONT_SMALL = `600 15px ${FONT}`;
export const FONT_TINY = `600 12px ${FONT}`;

// Level curve: the maze grows, loops multiply, keys appear, oil tightens.
// cols/rows are cell counts (walls live between cells).
export function levelSpec(level) {
  const t = Math.min(level - 1, 9);
  return {
    level,
    cols: 15 + t * 2,
    rows: 11 + t,
    braid: 0.06 + t * 0.025,        // fraction of dead ends opened into loops
    keys: level >= 2 ? 1 : 0,
    gems: 4 + t,
    flasks: 2 + Math.floor(t / 2),
    thorns: Math.floor(t * 1.5),    // slow cells that punish careless routes
    oilSeconds: 150 + t * 18,       // lantern budget for the whole run
    sight: 3.4 - Math.min(t, 5) * 0.14,
  };
}

export const MOVE_CELLS_PER_SEC = 7.5;
export const PULSE_OIL_COST = 4;    // seconds of oil per compass pulse
export const PULSE_SECONDS = 2.2;
export const FLASK_OIL = 28;
export const THORN_SLOW = 0.45;
