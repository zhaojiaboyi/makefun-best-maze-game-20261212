// Maze generation and routing.
// A maze is a grid of cells; each cell owns four walls. Generation carves a
// spanning tree with an iterative depth-first walk, then braids a few dead
// ends open so the player gets real route choices instead of one true path.

import { makeRng, shuffle } from './rng.js';

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function cellIndex(cols, x, y) {
  return y * cols + x;
}

function blankCells(cols, rows) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, n: true, e: true, s: true, w: true, visited: false });
    }
  }
  return cells;
}

function carvePassages(rng, cols, rows, cells) {
  const stack = [cells[0]];
  cells[0].visited = true;
  while (stack.length > 0) {
    const here = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = here.x + dir.dx;
      const ny = here.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const next = cells[cellIndex(cols, nx, ny)];
      if (!next.visited) options.push({ dir, next });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { dir, next } = options[Math.floor(rng() * options.length)];
    here[dir.wall] = false;
    next[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }
}

function openNeighbours(cols, rows, cells, cell) {
  const out = [];
  for (const dir of DIRS) {
    if (cell[dir.wall]) continue;
    const nx = cell.x + dir.dx;
    const ny = cell.y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    out.push(cells[cellIndex(cols, nx, ny)]);
  }
  return out;
}

function braidDeadEnds(rng, cols, rows, cells, fraction) {
  const deadEnds = cells.filter((c) => openNeighbours(cols, rows, cells, c).length === 1);
  for (const cell of shuffle(rng, deadEnds)) {
    if (rng() > fraction) continue;
    const closed = DIRS.filter((dir) => {
      if (!cell[dir.wall]) return false;
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows;
    });
    if (closed.length === 0) continue;
    const dir = closed[Math.floor(rng() * closed.length)];
    const other = cells[cellIndex(cols, cell.x + dir.dx, cell.y + dir.dy)];
    cell[dir.wall] = false;
    other[dir.opposite] = false;
  }
}

// Breadth-first distances from one cell; -1 means unreachable.
export function distancesFrom(cols, rows, cells, start) {
  const dist = new Array(cols * rows).fill(-1);
  const queue = [start];
  dist[cellIndex(cols, start.x, start.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head];
    const d = dist[cellIndex(cols, here.x, here.y)];
    for (const next of openNeighbours(cols, rows, cells, here)) {
      const i = cellIndex(cols, next.x, next.y);
      if (dist[i] === -1) {
        dist[i] = d + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest open route between two cells, as a list of cells to step onto.
// `blocked` is an optional Set of cell indexes treated as sealed (the gate).
export function findRoute(cols, rows, cells, from, to, blocked) {
  const prev = new Map();
  const seen = new Set([cellIndex(cols, from.x, from.y)]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head];
    if (here.x === to.x && here.y === to.y) break;
    for (const next of openNeighbours(cols, rows, cells, here)) {
      const i = cellIndex(cols, next.x, next.y);
      if (seen.has(i)) continue;
      if (blocked && blocked.has(i) && !(next.x === to.x && next.y === to.y)) continue;
      seen.add(i);
      prev.set(i, here);
      queue.push(next);
    }
  }
  const targetIndex = cellIndex(cols, to.x, to.y);
  if (!seen.has(targetIndex)) return null;
  const route = [];
  let cursor = to;
  while (!(cursor.x === from.x && cursor.y === from.y)) {
    route.push(cursor);
    cursor = prev.get(cellIndex(cols, cursor.x, cursor.y));
    if (!cursor) return null;
  }
  route.reverse();
  return route;
}

function farthestCell(cols, cells, dist, taken) {
  let best = null;
  let bestDist = -1;
  for (const cell of cells) {
    const i = cellIndex(cols, cell.x, cell.y);
    if (taken.has(i)) continue;
    if (dist[i] > bestDist) {
      bestDist = dist[i];
      best = cell;
    }
  }
  return best;
}

function scatter(rng, cols, cells, dist, taken, count, minDist) {
  const pool = cells.filter((cell) => {
    const i = cellIndex(cols, cell.x, cell.y);
    return !taken.has(i) && dist[i] >= minDist;
  });
  const chosen = shuffle(rng, pool).slice(0, count);
  for (const cell of chosen) taken.add(cellIndex(cols, cell.x, cell.y));
  return chosen.map((c) => ({ x: c.x, y: c.y }));
}

// Build one level: maze plus exit, key, gems, oil flasks and thorn cells,
// all placed by route distance so nothing important sits beside the start.
export function generateLevel(spec, seed) {
  const rng = makeRng(seed);
  const { cols, rows } = spec;
  const cells = blankCells(cols, rows);
  carvePassages(rng, cols, rows, cells);
  braidDeadEnds(rng, cols, rows, cells, spec.braid);
  for (const cell of cells) cell.visited = false;

  const start = cells[cellIndex(cols, 0, rows - 1)];
  const dist = distancesFrom(cols, rows, cells, start);
  const taken = new Set([cellIndex(cols, start.x, start.y)]);

  const exit = farthestCell(cols, cells, dist, taken);
  taken.add(cellIndex(cols, exit.x, exit.y));
  const solution = findRoute(cols, rows, cells, start, exit, null);

  let key = null;
  if (spec.keys > 0) {
    // The key hides off the solution route when the maze allows it, so the
    // direct run to the gate is never the whole level.
    const onRoute = new Set(solution.map((c) => cellIndex(cols, c.x, c.y)));
    const offRoute = cells.filter((c) => !taken.has(cellIndex(cols, c.x, c.y)) && !onRoute.has(cellIndex(cols, c.x, c.y)));
    const pool = offRoute.length > 0 ? offRoute : cells.filter((c) => !taken.has(cellIndex(cols, c.x, c.y)));
    pool.sort((a, b) => dist[cellIndex(cols, b.x, b.y)] - dist[cellIndex(cols, a.x, a.y)]);
    const pickFrom = pool.slice(0, Math.max(1, Math.floor(pool.length / 3)));
    const chosen = pickFrom[Math.floor(rng() * pickFrom.length)];
    key = { x: chosen.x, y: chosen.y };
    taken.add(cellIndex(cols, key.x, key.y));
  }

  const gems = scatter(rng, cols, cells, dist, taken, spec.gems, 4);
  const flasks = scatter(rng, cols, cells, dist, taken, spec.flasks, 5);
  const thorns = scatter(rng, cols, cells, dist, taken, spec.thorns, 6);

  return {
    cols,
    rows,
    cells,
    start: { x: start.x, y: start.y },
    exit: { x: exit.x, y: exit.y },
    key,
    gems,
    flasks,
    thorns,
    solutionLength: solution ? solution.length : 0,
  };
}
