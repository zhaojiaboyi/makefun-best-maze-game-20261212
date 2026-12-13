// Keyboard and mouse: held keys keep walking, clicks route or mark.
// The game logic lives in state.js; this file only translates events.

const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};

export function attachInput(canvas, handlers) {
  const held = [];
  let swipeStart = null;

  window.addEventListener('keydown', (event) => {
    const dir = KEY_DIRS[event.code];
    if (dir) {
      event.preventDefault();
      if (!held.includes(dir)) held.push(dir);
      handlers.onDir(dir);
      return;
    }
    if (event.repeat) return;
    if (event.code === 'Space') { event.preventDefault(); handlers.onChalk(); }
    else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight' || event.code === 'KeyF') handlers.onPulse();
    else if (event.code === 'Enter') handlers.onConfirm();
    else if (event.code === 'KeyR') handlers.onRestart();
    else if (event.code === 'KeyP' || event.code === 'Escape') handlers.onPause();
    else if (event.code === 'KeyM') handlers.onMute();
    else if (event.code === 'KeyH') handlers.onHelp();
    else if (event.code === 'KeyN') handlers.onNext();
  });

  window.addEventListener('keyup', (event) => {
    const dir = KEY_DIRS[event.code];
    if (!dir) return;
    const at = held.indexOf(dir);
    if (at >= 0) held.splice(at, 1);
  });

  canvas.addEventListener('pointerdown', (event) => {
    swipeStart = { x: event.clientX, y: event.clientY };
    handlers.onPointerDown(event);
  });

  canvas.addEventListener('pointerup', (event) => {
    if (swipeStart) {
      const dx = event.clientX - swipeStart.x;
      const dy = event.clientY - swipeStart.y;
      if (Math.hypot(dx, dy) > 42) {
        const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north');
        handlers.onDir(dir);
        swipeStart = null;
        return;
      }
    }
    swipeStart = null;
    handlers.onClick(event);
  });

  return {
    heldDir() {
      return held.length > 0 ? held[held.length - 1] : null;
    },
  };
}
