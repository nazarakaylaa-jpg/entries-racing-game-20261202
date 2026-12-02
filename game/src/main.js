// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what
// is there. The game moves between three screens: title (car select over a live
// attract-mode race), play and results.
//
// ?seed=N fixes the race. ?shot=grid|race|drift|finish (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, CARS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createRace, PHASE_COUNTDOWN, PHASE_FINISHED } from './race.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE, carCardAt } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const carParam = Number.parseInt(params.get('car') ?? '', 10);
let carIndex = Number.isInteger(carParam) && carParam >= 0 && carParam < CARS.length ? carParam : 0;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_KEY) ?? 'null');
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(value));
  } catch {
    // Storage can be off: the best result then lasts this visit only.
  }
}

let best = readBest();

function runShot(name) {
  const staged = stageShot(name, random, carIndex);
  let painted = 0;
  function paint() {
    renderer.draw(staged.race, staged.screen, carIndex, best, random);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => {
    // Clicking a car card on the title screen picks that car.
    const picked = carCardAt(x, y);
    if (picked >= 0 && screen === SCREEN_TITLE) carIndex = picked;
  });
  let screen = SCREEN_TITLE;
  let race = createRace(createRandom(seed), carIndex);
  let attract = createRace(createRandom(seed + 1), 0);
  let accumulator = 0;
  let last = performance.now();
  let lastCountLight = 3;
  let paused = false;

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    race = createRace(createRandom(seed), carIndex);
    screen = SCREEN_PLAY;
    lastCountLight = 3;
    announce(`Racing as ${CARS[carIndex].name}. 3 laps, 8 cars.`);
  }

  function finishRace() {
    screen = SCREEN_RESULTS;
    const p = race.state.player;
    const result = { position: p.position, time: p.finishTime };
    if (!best || result.position < best.position || (result.position === best.position && result.time < best.time)) {
      best = result;
      saveBest(best);
    }
    audio.finish();
    announce(`Finished P${p.position}. Best lap ${p.bestLap ? p.bestLap.toFixed(3) : '--'}.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const actions = input.actions();
    const picked = input.carKey();
    if (picked >= 0) carIndex = picked;
    if (actions.has(ACTION_MUTE)) audio.setMuted(!audio.isMuted());
    if (actions.has(ACTION_RESTART) && screen !== SCREEN_TITLE) startRace();

    if (screen === SCREEN_TITLE) {
      // Attract mode: an AI race rolls behind the title.
      attract.step({ throttle: 0, brake: 0, steer: 0 }, dt);
      if (actions.has(ACTION_CONFIRM)) startRace();
      renderer.draw(attract, SCREEN_TITLE, carIndex, best, random);
      input.endFrame();
      return;
    }

    if (actions.has(ACTION_PAUSE) && screen === SCREEN_PLAY) {
      paused = !paused;
      announce(paused ? 'Paused. P to resume.' : 'Racing.');
    }
    if (screen === SCREEN_RESULTS && actions.has(ACTION_CONFIRM)) startRace();

    if (!paused && screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const raceInput = input.readRace();
        if (raceInput.handbrake) raceInput.steer = raceInput.steer === 0 ? 0 : Math.sign(raceInput.steer) * 1;
        race.step(raceInput, STEP);
        const lights = race.state.phase === PHASE_COUNTDOWN ? Math.min(3, Math.ceil(race.state.countdown)) : 0;
        if (lights !== lastCountLight && lights > 0) {
          audio.countBeep(false);
          lastCountLight = lights;
        }
        if (race.state.phase !== PHASE_COUNTDOWN && lastCountLight !== 0) {
          audio.countBeep(true);
          lastCountLight = 0;
        }
        if (race.state.phase === PHASE_FINISHED && screen === SCREEN_PLAY) finishRace();
      }
      const p = race.state.player;
      audio.engine(Math.min(1, Math.abs(p.speed) / p.spec.topSpeed), p.drift > 0.45, p.scraping);
    }
    renderer.draw(race, screen, carIndex, best, random);
    input.endFrame();
  }

  // The attract race runs from the green light so the title backdrop is racing.
  attract.state.phase = 'race';
  attract.state.attract = true;
  announce('Ember Ridge Grand Prix. Pick a car and press Enter.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
