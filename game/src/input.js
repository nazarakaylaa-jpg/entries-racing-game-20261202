// Keyboard + mouse, read every frame. Keys are tracked as a set so the loop can ask
// "is this held" and "was this just pressed" separately; the canvas also reports
// clicks in view coordinates for the title-screen car cards.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';
export const ACTION_MUTE = 'mute';

export function createInput(canvas, onCarPick) {
  const keys = new Set();
  const pressed = new Set();
  let click = null;

  function code(e) {
    return e.code;
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!keys.has(e.code)) pressed.add(e.code);
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
    if (onCarPick) onCarPick(click.x, click.y);
  });

  function held(...codes) {
    return codes.some((c) => keys.has(c));
  }

  function justPressed(...codes) {
    return codes.some((c) => pressed.has(c));
  }

  /** The race controls for this frame: throttle 0..1, brake 0..1, steer -1..1. */
  function readRace() {
    const throttle = held('ArrowUp', 'KeyW') ? 1 : 0;
    const brake = held('ArrowDown', 'KeyS') ? 1 : 0;
    let steer = 0;
    if (held('ArrowLeft', 'KeyA')) steer -= 1;
    if (held('ArrowRight', 'KeyD')) steer += 1;
    // Space is a handbrake: full lock + a drift kick, the drift itself lives in cars.js.
    if (held('Space')) steer = steer === 0 ? 0 : Math.sign(steer);
    return { throttle, brake, steer, handbrake: held('Space') };
  }

  function actions() {
    const out = new Set();
    if (justPressed('Enter', 'Space')) out.add(ACTION_CONFIRM);
    if (justPressed('KeyP', 'Escape')) out.add(ACTION_PAUSE);
    if (justPressed('KeyR')) out.add(ACTION_RESTART);
    if (justPressed('KeyM')) out.add(ACTION_MUTE);
    return out;
  }

  function carKey() {
    if (justPressed('Digit1')) return 0;
    if (justPressed('Digit2')) return 1;
    if (justPressed('Digit3')) return 2;
    return -1;
  }

  function takeClick() {
    const c = click;
    click = null;
    return c;
  }

  function endFrame() {
    pressed.clear();
  }

  return { readRace, actions, carKey, takeClick, endFrame };
}
