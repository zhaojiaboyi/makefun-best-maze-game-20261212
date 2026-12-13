// Deterministic screenshot states (?shot=cover|title|deep|won&seed=7).
// Each state is reached by really walking the maze logic — teleporting the
// hero along the solution route and revealing fog cell by cell — so a
// screenshot always shows a run the game itself could have produced.

import { startLevel, revealAround, say } from './state.js';
import { findRoute, cellIndex } from './maze.js';

function walkAlong(run, route, upto) {
  const steps = Math.min(upto, route.length);
  for (let i = 0; i < steps; i++) {
    run.hero.x = route[i].x;
    run.hero.y = route[i].y;
    run.hero.px = run.hero.x;
    run.hero.py = run.hero.y;
    run.trail.add(cellIndex(run.maze.cols, run.hero.x, run.hero.y));
    revealAround(run);
  }
  run.steps = steps + 6;
  return steps;
}

function solutionRoute(run) {
  return findRoute(run.maze.cols, run.maze.rows, run.maze.cells, run.maze.start, run.maze.exit, null) || [];
}

export function applyShot(run, name) {
  if (name === 'title') {
    startLevel(run, 1);
    run.mode = 'title';
    const route = solutionRoute(run);
    walkAlong(run, route, Math.floor(route.length * 0.3));
    run.elapsed = 0;
    run.steps = 0;
    run.messageLeft = 0;
    return;
  }
  if (name === 'deep') {
    startLevel(run, 4);
    run.mode = 'playing';
    const route = solutionRoute(run);
    walkAlong(run, route, Math.floor(route.length * 0.62));
    run.elapsed = 96;
    run.oil = run.spec.oilSeconds * 0.58;
    run.gemsFound = 3;
    run.pulseLeft = 1.6;
    revealAround(run);
    say(run, 'Pulse! The gate bearing flashes gold.');
    return;
  }
  if (name === 'won') {
    startLevel(run, 2);
    run.mode = 'playing';
    const route = solutionRoute(run);
    walkAlong(run, route, route.length);
    run.elapsed = 74;
    run.oil = run.spec.oilSeconds * 0.44;
    run.gemsFound = 4;
    run.keysHeld = 1;
    run.maze.key = null;
    run.mode = 'won';
    run.finishStats = {
      level: 2,
      time: run.elapsed,
      steps: run.steps,
      par: run.maze.solutionLength,
      gems: run.gemsFound,
      oilLeft: Math.ceil(run.oil),
      mapped: Math.round((run.explored.size / (run.maze.cols * run.maze.rows)) * 100),
    };
    run.messageLeft = 0;
    return;
  }
  // cover: mid-run on level 2, key still out there, atlas half filled.
  startLevel(run, 2);
  run.mode = 'playing';
  const route = solutionRoute(run);
  walkAlong(run, route, Math.floor(route.length * 0.48));
  run.elapsed = 58;
  run.oil = run.spec.oilSeconds * 0.71;
  run.gemsFound = 2;
  run.pulseLeft = 1.8;
  revealAround(run);
  say(run, 'Find the brass key, then reach the green gate.');
}
