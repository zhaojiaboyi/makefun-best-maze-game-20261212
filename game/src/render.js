// Rendering: the board, the lantern light, the atlas that fills as you go,
// and the HUD that times and counts every run. Pure canvas, no assets.

import {
  VIEW_W, VIEW_H, HUD_H, MAP_W, BOARD_X, BOARD_Y, BOARD_W, BOARD_H,
  COLORS, FONT, FONT_BIG, FONT_TITLE, FONT_HUD, FONT_SMALL, FONT_TINY,
} from './config.js';
import { cellIndex } from './maze.js';
import { formatClock, gateLocked, scoreLine } from './state.js';

export function boardGeometry(run) {
  const cell = Math.min(BOARD_W / run.maze.cols, BOARD_H / run.maze.rows);
  const w = cell * run.maze.cols;
  const h = cell * run.maze.rows;
  return { cell, x: BOARD_X + (BOARD_W - w) / 2, y: BOARD_Y + (BOARD_H - h) / 2, w, h };
}

export function cellFromPoint(run, px, py) {
  const g = boardGeometry(run);
  const x = Math.floor((px - g.x) / g.cell);
  const y = Math.floor((py - g.y) / g.cell);
  if (x < 0 || y < 0 || x >= run.maze.cols || y >= run.maze.rows) return null;
  return { x, y };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.panel;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawHud(ctx, run) {
  panel(ctx, 16, 14, VIEW_W - 32, HUD_H - 22);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.gold;
  ctx.font = FONT_TITLE;
  ctx.fillText('LANTERN DEEP', 36, 42);
  ctx.fillStyle = COLORS.dim;
  ctx.font = FONT_TINY;
  ctx.fillText(`LEVEL ${run.level}  ·  map it, key it, escape it`, 38, 68);

  const stats = [
    ['TIME', formatClock(run.elapsed)],
    ['STEPS', String(run.steps)],
    ['PAR', String(run.maze.solutionLength)],
    ['GEMS', `${run.gemsFound} ◆`],
    ['KEY', run.maze.key ? 'not yet' : 'in hand'],
    ['MAPPED', `${Math.round((run.explored.size / (run.maze.cols * run.maze.rows)) * 100)}%`],
  ];
  let x = 392;
  for (const [label, value] of stats) {
    ctx.fillStyle = COLORS.dim;
    ctx.font = FONT_TINY;
    ctx.fillText(label, x, 34);
    ctx.fillStyle = COLORS.text;
    ctx.font = FONT_HUD;
    ctx.fillText(value, x, 60);
    x += label === 'MAPPED' ? 104 : 92;
  }

  // Oil gauge: the run's clock you can see draining.
  const gx = 972;
  const gw = 268;
  ctx.fillStyle = COLORS.dim;
  ctx.font = FONT_TINY;
  ctx.fillText('LANTERN OIL', gx, 34);
  ctx.fillStyle = '#0d1226';
  roundRect(ctx, gx, 46, gw, 20, 9);
  ctx.fill();
  const frac = Math.max(0, Math.min(1, run.oil / run.spec.oilSeconds));
  ctx.fillStyle = frac < 0.22 ? COLORS.danger : COLORS.ember;
  if (frac > 0) {
    roundRect(ctx, gx + 2, 48, Math.max(14, (gw - 4) * frac), 16, 7);
    ctx.fill();
  }
  ctx.fillStyle = COLORS.text;
  ctx.font = FONT_SMALL;
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.ceil(run.oil)}s`, gx + gw, 34);
  ctx.textAlign = 'left';
}

function drawCellFloor(ctx, run, g, cell) {
  const i = cellIndex(run.maze.cols, cell.x, cell.y);
  const x = g.x + cell.x * g.cell;
  const y = g.y + cell.y * g.cell;
  if (!run.explored.has(i)) {
    ctx.fillStyle = COLORS.fog;
    ctx.fillRect(x, y, g.cell, g.cell);
    ctx.fillStyle = 'rgba(114,134,196,0.10)';
    ctx.beginPath();
    ctx.arc(x + g.cell / 2, y + g.cell / 2, 1.6, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const near = Math.hypot(cell.x - run.hero.px, cell.y - run.hero.py) <= run.spec.sight;
  ctx.fillStyle = run.trail.has(i) ? COLORS.floorTrail : near ? COLORS.floor : COLORS.floorSeen;
  ctx.fillRect(x, y, g.cell, g.cell);
  if ((cell.x + cell.y) % 2 === 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(x, y, g.cell, g.cell);
  }
}

function drawWalls(ctx, run, g) {
  const thick = Math.max(3, g.cell * 0.16);
  ctx.lineCap = 'round';
  for (const cell of run.maze.cells) {
    const i = cellIndex(run.maze.cols, cell.x, cell.y);
    if (!run.explored.has(i)) continue;
    const x = g.x + cell.x * g.cell;
    const y = g.y + cell.y * g.cell;
    const near = Math.hypot(cell.x - run.hero.px, cell.y - run.hero.py) <= run.spec.sight + 0.6;
    ctx.strokeStyle = near ? COLORS.wallTop : COLORS.wallDark;
    ctx.lineWidth = thick;
    ctx.beginPath();
    if (cell.n) { ctx.moveTo(x, y); ctx.lineTo(x + g.cell, y); }
    if (cell.s) { ctx.moveTo(x, y + g.cell); ctx.lineTo(x + g.cell, y + g.cell); }
    if (cell.w) { ctx.moveTo(x, y); ctx.lineTo(x, y + g.cell); }
    if (cell.e) { ctx.moveTo(x + g.cell, y); ctx.lineTo(x + g.cell, y + g.cell); }
    ctx.stroke();
  }
  ctx.strokeStyle = COLORS.wall;
  ctx.lineWidth = 4;
  ctx.strokeRect(g.x, g.y, g.w, g.h);
}

function drawExitGate(ctx, run, g, now) {
  const { exit } = run.maze;
  const x = g.x + (exit.x + 0.5) * g.cell;
  const y = g.y + (exit.y + 0.5) * g.cell;
  const pulse = 0.5 + 0.5 * Math.sin(now / 320);
  const glow = ctx.createRadialGradient(x, y, 2, x, y, g.cell * (1.5 + pulse * 0.5));
  glow.addColorStop(0, 'rgba(61,255,176,0.55)');
  glow.addColorStop(1, 'rgba(61,255,176,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, g.cell * 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.exitDeep;
  roundRect(ctx, x - g.cell * 0.34, y - g.cell * 0.42, g.cell * 0.68, g.cell * 0.84, g.cell * 0.3);
  ctx.fill();
  ctx.strokeStyle = COLORS.exit;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = COLORS.exit;
  ctx.beginPath();
  ctx.arc(x, y - g.cell * 0.08, g.cell * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(x - 2, y - g.cell * 0.08, 4, g.cell * 0.24);
  if (gateLocked(run)) {
    ctx.fillStyle = COLORS.gold;
    ctx.font = `800 ${Math.max(11, g.cell * 0.34)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('LOCKED', x, y + g.cell * 0.72);
    ctx.textAlign = 'left';
  }
  // Beacon: a thin light column so the way out reads even through fog edges.
  ctx.fillStyle = `rgba(61,255,176,${0.10 + pulse * 0.08})`;
  ctx.fillRect(x - 3, g.y, 6, y - g.y);
}

function drawItems(ctx, run, g, now) {
  const bob = Math.sin(now / 280) * g.cell * 0.05;
  const centre = (item) => [g.x + (item.x + 0.5) * g.cell, g.y + (item.y + 0.5) * g.cell];
  const seen = (item) => run.explored.has(cellIndex(run.maze.cols, item.x, item.y));

  for (const thorn of run.maze.thorns) {
    if (!seen(thorn)) continue;
    const [x, y] = centre(thorn);
    ctx.strokeStyle = '#7ee08a';
    ctx.lineWidth = 2.4;
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(x + k * g.cell * 0.18, y + g.cell * 0.26);
      ctx.quadraticCurveTo(x + k * g.cell * 0.3, y, x + k * g.cell * 0.12, y - g.cell * 0.3);
      ctx.stroke();
    }
  }
  for (const gem of run.maze.gems) {
    if (!seen(gem)) continue;
    const [x, y] = centre(gem);
    const r = g.cell * 0.24;
    ctx.fillStyle = COLORS.gem;
    ctx.beginPath();
    ctx.moveTo(x, y - r + bob);
    ctx.lineTo(x + r * 0.75, y + bob);
    ctx.lineTo(x, y + r + bob);
    ctx.lineTo(x - r * 0.75, y + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(x - r * 0.25, y - r * 0.3 + bob, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const flask of run.maze.flasks) {
    if (!seen(flask)) continue;
    const [x, y] = centre(flask);
    ctx.fillStyle = COLORS.flask;
    roundRect(ctx, x - g.cell * 0.16, y - g.cell * 0.2 + bob, g.cell * 0.32, g.cell * 0.44, 6);
    ctx.fill();
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(x - g.cell * 0.07, y - g.cell * 0.34 + bob, g.cell * 0.14, g.cell * 0.14);
  }
  if (run.maze.key && seen(run.maze.key)) {
    const [x, y] = centre(run.maze.key);
    ctx.strokeStyle = COLORS.key;
    ctx.lineWidth = Math.max(3, g.cell * 0.1);
    ctx.beginPath();
    ctx.arc(x - g.cell * 0.14, y + bob, g.cell * 0.17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y + bob);
    ctx.lineTo(x + g.cell * 0.34, y + bob);
    ctx.moveTo(x + g.cell * 0.24, y + bob);
    ctx.lineTo(x + g.cell * 0.24, y + g.cell * 0.16 + bob);
    ctx.moveTo(x + g.cell * 0.34, y + bob);
    ctx.lineTo(x + g.cell * 0.34, y + g.cell * 0.2 + bob);
    ctx.stroke();
  }
  for (const i of run.chalk) {
    const cx = i % run.maze.cols;
    const cy = Math.floor(i / run.maze.cols);
    const x = g.x + (cx + 0.5) * g.cell;
    const y = g.y + (cy + 0.5) * g.cell;
    const r = g.cell * 0.2;
    ctx.strokeStyle = COLORS.chalk;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r);
    ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r);
    ctx.stroke();
  }
}

function drawRoute(ctx, run, g) {
  if (run.route.length === 0) return;
  ctx.fillStyle = COLORS.gold;
  for (const cell of run.route) {
    ctx.beginPath();
    ctx.arc(g.x + (cell.x + 0.5) * g.cell, g.y + (cell.y + 0.5) * g.cell, Math.max(2.5, g.cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHero(ctx, run, g, now) {
  const x = g.x + (run.hero.px + 0.5) * g.cell;
  const y = g.y + (run.hero.py + 0.5) * g.cell;
  const flicker = 0.92 + 0.08 * Math.sin(now / 90) * Math.sin(now / 37);
  const light = ctx.createRadialGradient(x, y, 4, x, y, g.cell * run.spec.sight * flicker);
  light.addColorStop(0, 'rgba(255,200,87,0.34)');
  light.addColorStop(0.55, 'rgba(255,138,61,0.13)');
  light.addColorStop(1, 'rgba(255,138,61,0)');
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(x, y, g.cell * run.spec.sight, 0, Math.PI * 2);
  ctx.fill();

  const r = g.cell * 0.3;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.95, r * 0.85, r * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.heroCloak;
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.25);
  ctx.quadraticCurveTo(x + r * 1.05, y - r * 0.2, x + r * 0.8, y + r);
  ctx.lineTo(x - r * 0.8, y + r);
  ctx.quadraticCurveTo(x - r * 1.05, y - r * 0.2, x, y - r * 1.25);
  ctx.fill();
  ctx.fillStyle = COLORS.hero;
  ctx.beginPath();
  ctx.arc(x, y - r * 0.55, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  const dirVec = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] }[run.hero.facing];
  const lx = x + dirVec[0] * r * 1.15;
  const ly = y + dirVec[1] * r * 0.7 + r * 0.25;
  ctx.fillStyle = COLORS.gold;
  roundRect(ctx, lx - r * 0.3, ly - r * 0.38, r * 0.6, r * 0.76, 4);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(lx, ly, r * 0.2, 0, Math.PI * 2);
  ctx.fill();

  if (run.pulseLeft > 0) {
    const ex = g.x + (run.maze.exit.x + 0.5) * g.cell;
    const ey = g.y + (run.maze.exit.y + 0.5) * g.cell;
    const angle = Math.atan2(ey - y, ex - x);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.moveTo(g.cell * 1.15, 0);
    ctx.lineTo(g.cell * 0.72, -g.cell * 0.2);
    ctx.lineTo(g.cell * 0.72, g.cell * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawParticles(ctx, run, g) {
  for (const p of run.particles) {
    const x = g.x + (p.x + 0.5) * g.cell;
    const y = g.y + (p.y + 0.5) * g.cell;
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2, g.cell * 0.08), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// The atlas: only explored corridors exist here, so it visibly fills.
function drawAtlas(ctx, run) {
  const x0 = VIEW_W - MAP_W - 16;
  const y0 = BOARD_Y;
  panel(ctx, x0, y0, MAP_W, BOARD_H);
  ctx.fillStyle = COLORS.gold;
  ctx.font = FONT_HUD;
  ctx.fillText('ATLAS', x0 + 20, y0 + 30);
  ctx.fillStyle = COLORS.dim;
  ctx.font = FONT_TINY;
  ctx.fillText('fills as you explore', x0 + 92, y0 + 30);

  const innerW = MAP_W - 40;
  const innerH = 330;
  const cell = Math.min(innerW / run.maze.cols, innerH / run.maze.rows);
  const mx = x0 + (MAP_W - cell * run.maze.cols) / 2;
  const my = y0 + 52;
  ctx.fillStyle = '#0d1226';
  ctx.fillRect(mx - 6, my - 6, cell * run.maze.cols + 12, cell * run.maze.rows + 12);
  for (const c of run.maze.cells) {
    const i = cellIndex(run.maze.cols, c.x, c.y);
    if (!run.explored.has(i)) continue;
    ctx.fillStyle = run.trail.has(i) ? '#4a5fa8' : '#2c3a6e';
    ctx.fillRect(mx + c.x * cell, my + c.y * cell, cell, cell);
  }
  ctx.strokeStyle = '#8fa3e0';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (const c of run.maze.cells) {
    const i = cellIndex(run.maze.cols, c.x, c.y);
    if (!run.explored.has(i)) continue;
    const x = mx + c.x * cell;
    const y = my + c.y * cell;
    if (c.n) { ctx.moveTo(x, y); ctx.lineTo(x + cell, y); }
    if (c.s) { ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y + cell); }
    if (c.w) { ctx.moveTo(x, y); ctx.lineTo(x, y + cell); }
    if (c.e) { ctx.moveTo(x + cell, y); ctx.lineTo(x + cell, y + cell); }
  }
  ctx.stroke();
  const dot = (item, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(mx + (item.x + 0.5) * cell, my + (item.y + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  if (run.explored.has(cellIndex(run.maze.cols, run.maze.exit.x, run.maze.exit.y)) || run.pulseLeft > 0) {
    dot(run.maze.exit, COLORS.exit, Math.max(4, cell * 0.42));
  }
  if (run.maze.key && run.explored.has(cellIndex(run.maze.cols, run.maze.key.x, run.maze.key.y))) {
    dot(run.maze.key, COLORS.key, Math.max(3.5, cell * 0.36));
  }
  dot(run.hero, COLORS.ember, Math.max(4, cell * 0.44));
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(mx + (run.hero.x + 0.5) * cell, my + (run.hero.y + 0.5) * cell, Math.max(4, cell * 0.44), 0, Math.PI * 2);
  ctx.stroke();

  const ly = my + cell * run.maze.rows + 34;
  const legend = [
    [COLORS.ember, 'you, with the lantern'],
    [COLORS.exit, gateLocked(run) ? 'exit gate (locked: needs key)' : 'exit gate (open)'],
    [COLORS.key, 'brass key'],
    [COLORS.gem, 'gem  ·  pink flask = +oil'],
    ['#7ee08a', 'thorns: slow, -2s oil'],
  ];
  ctx.font = FONT_SMALL;
  legend.forEach(([color, text], i) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x0 + 28, ly + i * 27, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.text;
    ctx.fillText(text, x0 + 46, ly + i * 27);
  });

  const hy = ly + legend.length * 27 + 16;
  ctx.fillStyle = COLORS.dim;
  ctx.font = FONT_SMALL;
  const help = [
    'WASD / arrows  walk',
    'Click mapped corridor  route there',
    'Space  chalk mark    F  compass pulse',
    'R restart   P pause   H help   M mute',
  ];
  help.forEach((line, i) => ctx.fillText(line, x0 + 20, hy + i * 24));
}

function drawMessage(ctx, run) {
  if (run.messageLeft <= 0 || !run.message) return;
  ctx.font = FONT_HUD;
  const w = ctx.measureText(run.message).width + 44;
  const x = (VIEW_W - MAP_W - w) / 2;
  const y = VIEW_H - 58;
  ctx.fillStyle = 'rgba(13,18,38,0.92)';
  roundRect(ctx, x, y, w, 42, 12);
  ctx.fill();
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'center';
  ctx.fillText(run.message, x + w / 2, y + 22);
  ctx.textAlign = 'left';
}

function overlay(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(5,7,16,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 640;
  const h = 120 + lines.length * 36;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = FONT_BIG;
  ctx.fillText(title, VIEW_W / 2, y + 62);
  ctx.font = FONT_HUD;
  lines.forEach((line, i) => {
    ctx.fillStyle = i === lines.length - 1 ? COLORS.gold : COLORS.text;
    ctx.fillText(line, VIEW_W / 2, y + 118 + i * 36);
  });
  ctx.textAlign = 'left';
}

export function drawGame(ctx, run, now) {
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const g = boardGeometry(run);
  ctx.save();
  if (run.shake > 0) {
    ctx.translate((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7);
  }
  panel(ctx, BOARD_X - 8, BOARD_Y - 8, BOARD_W + 16, BOARD_H + 16);
  for (const cell of run.maze.cells) drawCellFloor(ctx, run, g, cell);
  drawExitGate(ctx, run, g, now);
  drawItems(ctx, run, g, now);
  drawRoute(ctx, run, g);
  drawWalls(ctx, run, g);
  drawHero(ctx, run, g, now);
  drawParticles(ctx, run, g);
  ctx.restore();
  drawHud(ctx, run);
  drawAtlas(ctx, run);
  drawMessage(ctx, run);

  if (run.mode === 'title') {
    overlay(ctx, 'LANTERN DEEP', [
      'A dark maze. One lantern. A map you draw by walking.',
      'Find the brass key, open the green gate, beat the oil.',
      'WASD / arrows walk · click a mapped corridor to route',
      'Space chalk · F compass pulse (burns oil) · H help',
      'Press Enter to light the lantern',
    ], COLORS.gold);
  } else if (run.mode === 'won' && run.finishStats) {
    const s = run.finishStats;
    overlay(ctx, 'GATE OPEN — YOU ESCAPED', [
      `Level ${s.level} cleared in ${formatClock(s.time)} · ${s.steps} steps (par ${s.par})`,
      `Gems ${s.gems} · oil left ${s.oilLeft}s · atlas ${s.mapped}% mapped`,
      scoreLine(run),
      'Press N or Enter for the next, deeper maze',
    ], COLORS.exit);
  } else if (run.mode === 'dark') {
    overlay(ctx, 'THE LANTERN DIED', [
      `Level ${run.level} · ${run.steps} steps · ${formatClock(run.elapsed)} in the dark`,
      'Grab pink oil flasks, pulse less, chalk your dead ends.',
      'Press R to relight and retry this maze',
    ], COLORS.danger);
  } else if (run.paused) {
    overlay(ctx, 'PAUSED', ['The oil holds its breath.', 'Press P to keep walking'], COLORS.text);
  } else if (run.help) {
    overlay(ctx, 'HOW TO PLAY', [
      'Walk with WASD / arrows / swipe. Click any mapped',
      'corridor and the lantern-bearer routes there for you.',
      'The atlas (right) only shows corridors you have seen.',
      'Key opens the gate. Gems are score. Flasks refill oil.',
      'Thorns slow you and cost oil. Chalk marks dead ends.',
      'Press H to close',
    ], COLORS.gold);
  }
}
