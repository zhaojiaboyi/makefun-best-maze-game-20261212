// Run state: one object the whole game reads, plus the rules that move it.
// Modes: title -> playing -> won / dark (oil gone) -> next level or retry.

import { levelSpec, MOVE_CELLS_PER_SEC, PULSE_OIL_COST, PULSE_SECONDS, FLASK_OIL, THORN_SLOW } from './config.js';
import { generateLevel, findRoute, cellIndex, DIRS } from './maze.js';
import { hashSeed } from './rng.js';

export function createRun(seedText) {
  return {
    seedText,
    mode: 'title',
    level: 1,
    totalGems: 0,
    totalSteps: 0,
    totalTime: 0,
    bestLevel: 1,
    muted: false,
    paused: false,
    help: false,
    maze: null,
    spec: null,
    hero: null,
    explored: new Set(),
    trail: new Set(),
    chalk: new Set(),
    route: [],
    keysHeld: 0,
    gemsFound: 0,
    steps: 0,
    elapsed: 0,
    oil: 0,
    pulseLeft: 0,
    message: '',
    messageLeft: 0,
    particles: [],
    shake: 0,
    finishStats: null,
  };
}

export function startLevel(run, level) {
  run.level = level;
  run.bestLevel = Math.max(run.bestLevel, level);
  run.spec = levelSpec(level);
  const seed = hashSeed(`${run.seedText}:level:${level}`);
  run.maze = generateLevel(run.spec, seed);
  run.hero = {
    x: run.maze.start.x,
    y: run.maze.start.y,
    px: run.maze.start.x,
    py: run.maze.start.y,
    facing: 'east',
    moving: null,
  };
  run.explored = new Set();
  run.trail = new Set([cellIndex(run.maze.cols, run.hero.x, run.hero.y)]);
  run.chalk = new Set();
  run.route = [];
  run.keysHeld = 0;
  run.gemsFound = 0;
  run.steps = 0;
  run.elapsed = 0;
  run.oil = run.spec.oilSeconds;
  run.pulseLeft = 0;
  run.particles = [];
  run.finishStats = null;
  revealAround(run);
  say(run, run.maze.key ? 'Find the brass key, then reach the green gate.' : 'Reach the green gate before the oil dies.');
  return run;
}

export function say(run, text) {
  run.message = text;
  run.messageLeft = 4.5;
}

export function cellAt(run, x, y) {
  return run.maze.cells[cellIndex(run.maze.cols, x, y)];
}

export function gateLocked(run) {
  return Boolean(run.maze.key) && run.keysHeld === 0;
}

// Fog rule: cells near the lantern are explored for good; the atlas on the
// right only ever shows what this set holds, so the map fills as you walk.
export function revealAround(run) {
  const { cols, rows } = run.maze;
  const radius = run.spec.sight + (run.pulseLeft > 0 ? 3.2 : 0);
  const r = Math.ceil(radius);
  for (let y = run.hero.y - r; y <= run.hero.y + r; y++) {
    for (let x = run.hero.x - r; x <= run.hero.x + r; x++) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      const d = Math.hypot(x - run.hero.x, y - run.hero.y);
      if (d <= radius) run.explored.add(cellIndex(cols, x, y));
    }
  }
}

function burst(run, x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    run.particles.push({
      x, y,
      vx: Math.cos(angle) * (0.8 + Math.random() * 1.6),
      vy: Math.sin(angle) * (0.8 + Math.random() * 1.6) - 0.6,
      life: 0.7 + Math.random() * 0.5,
      age: 0,
      color,
    });
  }
}

function collectAt(run, x, y) {
  const maze = run.maze;
  if (maze.key && maze.key.x === x && maze.key.y === y) {
    maze.key = null;
    run.keysHeld += 1;
    burst(run, x, y, '#ffd94d', 18);
    say(run, 'Brass key in hand. The green gate will open now.');
    return 'key';
  }
  const gemAt = maze.gems.findIndex((g) => g.x === x && g.y === y);
  if (gemAt >= 0) {
    maze.gems.splice(gemAt, 1);
    run.gemsFound += 1;
    run.totalGems += 1;
    burst(run, x, y, '#5ee7ff', 12);
    say(run, `Gem ${run.gemsFound} pocketed.`);
    return 'gem';
  }
  const flaskAt = maze.flasks.findIndex((f) => f.x === x && f.y === y);
  if (flaskAt >= 0) {
    maze.flasks.splice(flaskAt, 1);
    run.oil = Math.min(run.spec.oilSeconds, run.oil + FLASK_OIL);
    burst(run, x, y, '#ff7d9c', 14);
    say(run, `Oil flask: +${FLASK_OIL}s of lantern light.`);
    return 'flask';
  }
  return null;
}

function arrive(run, events) {
  const { x, y } = run.hero;
  run.steps += 1;
  run.totalSteps += 1;
  run.trail.add(cellIndex(run.maze.cols, x, y));
  revealAround(run);
  const got = collectAt(run, x, y);
  if (got) events.push(got);
  if (run.maze.thorns.some((t) => t.x === x && t.y === y)) {
    run.oil = Math.max(0, run.oil - 2);
    run.shake = 0.25;
    events.push('thorn');
    say(run, 'Thorns! The lantern sputters: -2s oil.');
  }
  if (x === run.maze.exit.x && y === run.maze.exit.y) {
    if (gateLocked(run)) {
      say(run, 'Locked. The gate wants the brass key first.');
      events.push('locked');
    } else {
      run.mode = 'won';
      run.finishStats = {
        level: run.level,
        time: run.elapsed,
        steps: run.steps,
        par: run.maze.solutionLength,
        gems: run.gemsFound,
        oilLeft: Math.ceil(run.oil),
        mapped: Math.round((run.explored.size / (run.maze.cols * run.maze.rows)) * 100),
      };
      burst(run, x, y, '#3dffb0', 42);
      events.push('won');
    }
  }
}

// Ask the hero to step one cell; returns false when a wall says no.
export function stepHero(run, dirName) {
  if (run.mode !== 'playing' || run.hero.moving) return false;
  const dir = DIRS.find((d) => d.name === dirName);
  const here = cellAt(run, run.hero.x, run.hero.y);
  run.hero.facing = dirName;
  if (here[dir.wall]) return false;
  const nx = run.hero.x + dir.dx;
  const ny = run.hero.y + dir.dy;
  if (nx === run.maze.exit.x && ny === run.maze.exit.y && gateLocked(run)) {
    say(run, 'Locked. The gate wants the brass key first.');
    run.shake = 0.18;
    return false;
  }
  run.hero.moving = { fromX: run.hero.x, fromY: run.hero.y, toX: nx, toY: ny, t: 0 };
  run.route = [];
  return true;
}

// Click-to-walk: route through corridors the atlas has already mapped.
export function routeHeroTo(run, tx, ty) {
  if (run.mode !== 'playing') return false;
  const { cols, rows, cells } = run.maze;
  if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) return false;
  if (!run.explored.has(cellIndex(cols, tx, ty))) {
    say(run, 'That corridor is still dark. Walk it first, then click.');
    return false;
  }
  const blocked = gateLocked(run) ? new Set([cellIndex(cols, run.maze.exit.x, run.maze.exit.y)]) : null;
  const route = findRoute(cols, rows, cells, { x: run.hero.x, y: run.hero.y }, { x: tx, y: ty }, blocked);
  if (!route || route.length === 0) return false;
  run.route = route;
  return true;
}

export function toggleChalk(run) {
  const i = cellIndex(run.maze.cols, run.hero.x, run.hero.y);
  if (run.chalk.has(i)) run.chalk.delete(i);
  else run.chalk.add(i);
  return run.chalk.has(i);
}

// Compass pulse: burn oil to briefly see farther and flash the exit bearing.
export function compassPulse(run) {
  if (run.mode !== 'playing' || run.pulseLeft > 0) return false;
  if (run.oil <= PULSE_OIL_COST + 1) {
    say(run, 'Not enough oil to pulse.');
    return false;
  }
  run.oil -= PULSE_OIL_COST;
  run.pulseLeft = PULSE_SECONDS;
  revealAround(run);
  say(run, 'Pulse! The gate bearing flashes gold.');
  return true;
}

export function tick(run, dt) {
  const events = [];
  if (run.messageLeft > 0) run.messageLeft -= dt;
  if (run.shake > 0) run.shake -= dt;
  for (const p of run.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 2.4 * dt;
  }
  run.particles = run.particles.filter((p) => p.age < p.life);
  if (run.mode !== 'playing' || run.paused) return events;

  run.elapsed += dt;
  run.totalTime += dt;
  run.oil -= dt;
  if (run.pulseLeft > 0) {
    run.pulseLeft -= dt;
    revealAround(run);
  }
  if (run.oil <= 0) {
    run.oil = 0;
    run.mode = 'dark';
    events.push('dark');
    return events;
  }

  const hero = run.hero;
  if (!hero.moving && run.route.length > 0) {
    const next = run.route.shift();
    const dx = next.x - hero.x;
    const dy = next.y - hero.y;
    const dir = DIRS.find((d) => d.dx === dx && d.dy === dy);
    if (dir) {
      const saved = run.route;
      if (stepHero(run, dir.name)) run.route = saved;
      else run.route = [];
    } else {
      run.route = [];
    }
  }
  if (hero.moving) {
    const onThorns = run.maze.thorns.some((t) => t.x === hero.moving.toX && t.y === hero.moving.toY);
    const speed = MOVE_CELLS_PER_SEC * (onThorns ? THORN_SLOW : 1);
    hero.moving.t += dt * speed;
    const t = Math.min(1, hero.moving.t);
    const ease = t * t * (3 - 2 * t);
    hero.px = hero.moving.fromX + (hero.moving.toX - hero.moving.fromX) * ease;
    hero.py = hero.moving.fromY + (hero.moving.toY - hero.moving.fromY) * ease;
    if (t >= 1) {
      hero.x = hero.moving.toX;
      hero.y = hero.moving.toY;
      hero.px = hero.x;
      hero.py = hero.y;
      hero.moving = null;
      arrive(run, events);
    }
  }
  return events;
}

export function formatClock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function scoreLine(run) {
  const stats = run.finishStats;
  if (!stats) return '';
  const over = Math.max(0, stats.steps - stats.par);
  const grade = over === 0 ? 'A flawless route.' : over <= 8 ? 'A clean route.' : over <= 20 ? 'A wandering route.' : 'The maze earned that one.';
  return grade;
}
