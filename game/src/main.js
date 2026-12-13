// Lantern Deep entry point: canvas sizing, the frame loop, and wiring
// input events to the run rules in state.js and sounds in audio.js.

import { VIEW_W, VIEW_H } from './config.js';
import {
  createRun, startLevel, tick, stepHero, routeHeroTo,
  toggleChalk, compassPulse, say,
} from './state.js';
import { drawGame, cellFromPoint } from './render.js';
import { attachInput } from './input.js';
import { applyShot } from './shots.js';
import * as sfx from './audio.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seedText = params.get('seed') || 'lantern-deep';
const run = createRun(seedText);
startLevel(run, 1);
run.mode = 'title';
const shot = params.get('shot');
if (shot) applyShot(run, shot);

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
  canvas.style.left = `${Math.floor((window.innerWidth - VIEW_W * scale) / 2)}px`;
  canvas.style.top = `${Math.floor((window.innerHeight - VIEW_H * scale) / 2)}px`;
  canvas.style.position = 'fixed';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function announce(text) {
  if (status) status.textContent = text;
}

function beginRun() {
  sfx.unlockAudio();
  if (run.mode === 'title') {
    startLevel(run, 1);
    run.mode = 'playing';
    announce('Level 1. Reach the green gate before the oil runs out.');
  } else if (run.mode === 'won') {
    startLevel(run, run.level + 1);
    run.mode = 'playing';
    announce(`Level ${run.level}. Bigger maze, same lantern.`);
  } else if (run.mode === 'dark') {
    startLevel(run, run.level);
    run.mode = 'playing';
  }
}

function soundFor(event) {
  if (run.muted) return;
  if (event === 'gem') sfx.playGem();
  else if (event === 'key') sfx.playKey();
  else if (event === 'flask') sfx.playFlask();
  else if (event === 'thorn') sfx.playThorn();
  else if (event === 'locked') sfx.playLocked();
  else if (event === 'won') sfx.playWon();
  else if (event === 'dark') sfx.playDark();
}

const input = attachInput(canvas, {
  onDir(dir) {
    sfx.unlockAudio();
    if (run.mode === 'title') { beginRun(); return; }
    if (run.mode !== 'playing' || run.paused) return;
    if (!stepHero(run, dir) && !run.muted) sfx.playThud();
  },
  onChalk() {
    if (run.mode !== 'playing') return;
    const marked = toggleChalk(run);
    say(run, marked ? 'Chalk mark left. Dead ends remember.' : 'Chalk mark rubbed out.');
  },
  onPulse() {
    if (compassPulse(run) && !run.muted) sfx.playPulse();
  },
  onConfirm() { beginRun(); },
  onNext() {
    if (run.mode === 'won') beginRun();
  },
  onRestart() {
    sfx.unlockAudio();
    startLevel(run, run.mode === 'title' ? 1 : run.level);
    run.mode = 'playing';
    say(run, 'Lantern relit. Same maze, fresh oil.');
  },
  onPause() {
    if (run.mode === 'playing') run.paused = !run.paused;
  },
  onMute() {
    run.muted = !run.muted;
    say(run, run.muted ? 'Sound off.' : 'Sound on.');
  },
  onHelp() {
    run.help = !run.help;
  },
  onPointerDown() {
    sfx.unlockAudio();
  },
  onClick(event) {
    if (run.mode === 'title' || run.mode === 'won' || run.mode === 'dark') {
      beginRun();
      return;
    }
    if (run.mode !== 'playing' || run.paused) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * VIEW_W;
    const py = ((event.clientY - rect.top) / rect.height) * VIEW_H;
    const cell = cellFromPoint(run, px, py);
    if (!cell) return;
    if (cell.x === run.hero.x && cell.y === run.hero.y) {
      toggleChalk(run);
      return;
    }
    if (routeHeroTo(run, cell.x, cell.y)) {
      say(run, 'Routing through mapped corridors…');
    }
  },
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (run.mode === 'playing' && !run.paused && !run.hero.moving && run.route.length === 0) {
    const dir = input.heldDir();
    if (dir) stepHero(run, dir);
  }
  const wasMoving = Boolean(run.hero.moving);
  const events = tick(run, dt);
  if (wasMoving && !run.hero.moving && run.mode === 'playing' && !run.muted) sfx.playStep();
  for (const event of events) soundFor(event);
  drawGame(ctx, run, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
