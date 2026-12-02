// The race: grid, countdown lights, laps, positions, times and the particles a race
// leaves behind (skid marks, drift smoke, wall sparks, off-track dust). No drawing
// and no browser in here — step() advances the race, the renderer paints the state.
import { CARS, FIELD_SIZE, LAPS, RIVALS, STEP } from './config.js';
import { createCar, separateCars, stepCar } from './cars.js';
import { driveAI } from './ai.js';
import { buildTrack } from './track.js';

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_FINISHED = 'finished';

export function createRace(random, carIndex) {
  const track = buildTrack();
  const playerSpec = { ...CARS[carIndex], skill: 1 };
  const cars = [];
  // Grid: two columns behind the start line, player last so the climb reads.
  const start = track.pts[0];
  const a0 = track.angle[0];
  const nx = -Math.sin(a0);
  const ny = Math.cos(a0);
  for (let i = 0; i < FIELD_SIZE; i += 1) {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const spec = i === FIELD_SIZE - 1 ? playerSpec : { ...RIVALS[i], skill: RIVALS[i].skill };
    const gx = start[0] - Math.cos(a0) * (30 + row * 72) + nx * (col === 0 ? -26 : 26);
    const gy = start[1] - Math.sin(a0) * (30 + row * 72) + ny * (col === 0 ? -26 : 26);
    const car = createCar(spec, gx, gy, a0);
    car.isPlayer = i === FIELD_SIZE - 1;
    car.name = i === FIELD_SIZE - 1 ? playerSpec.name : RIVALS[i].name;
    car.lap = 1;
    car.raceTime = 0;
    car.lapStart = 0;
    car.lastLap = null;
    car.bestLap = null;
    car.finished = false;
    car.finishTime = null;
    car.halfPassed = false;
    car.started = false;
    car.progress = 0;
    car.position = i + 1;
    cars.push(car);
  }
  const state = {
    track, cars, player: cars[FIELD_SIZE - 1],
    phase: PHASE_COUNTDOWN, countdown: 3.2, goFlash: 0,
    time: 0, message: '', messageT: 0,
    skid: [], smoke: [], sparks: [], dust: [],
    lapTimes: [], attract: false,
  };

  function progressOf(car) {
    return (car.lap - 1) * track.total + car.s;
  }

  function updatePositions() {
    const order = [...cars].sort((a, b) => progressOf(b) - progressOf(a));
    order.forEach((car, i) => { car.position = i + 1; });
    cars.forEach((car) => { car.progress = progressOf(car); });
  }

  function step(input, dt) {
    if (state.phase === PHASE_COUNTDOWN) {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.phase = PHASE_RACE;
        state.goFlash = 1;
        state.message = 'GO!';
        state.messageT = 1.2;
      }
      return;
    }
    if (state.phase === PHASE_FINISHED) {
      // Cars roll on gently behind the winner for the results backdrop.
      for (const car of cars) {
        if (!car.finished) stepCar(car, driveAI(car, track, dt, state.player.progress), dt, track);
      }
      return;
    }
    state.time += dt;
    state.goFlash = Math.max(0, state.goFlash - dt * 1.5);
    state.messageT = Math.max(0, state.messageT - dt);

    for (const car of cars) {
      if (car.finished) continue;
      const control = (car.isPlayer && !state.attract) ? input : driveAI(car, track, dt, state.player.progress);
      const prevS = car.s;
      stepCar(car, control, dt, track);
      // Lap crossing: the start line only counts after the halfway mark, so a
      // shortcut across the infield can never steal a lap.
      if (car.s > track.total * 0.5) car.halfPassed = true;
      if (prevS > track.total * 0.85 && car.s < track.total * 0.15 && car.halfPassed) {
        car.halfPassed = false;
        if (!car.started) {
          // First crossing is the race start, not a lap: the grid sits behind the
          // line, so this crossing starts lap 1 instead of completing one.
          car.started = true;
          car.lapStart = state.time;
          continue;
        }
        const lapTime = state.time - car.lapStart;
        car.lapStart = state.time;
        car.lastLap = lapTime;
        if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
        if (car.isPlayer) state.lapTimes.push(lapTime);
        car.lap += 1;
        if (car.lap > LAPS) {
          car.finished = true;
          car.finishTime = state.time;
          if (car.isPlayer) {
            state.phase = PHASE_FINISHED;
            state.message = `FINISH — P${car.position} of ${FIELD_SIZE}`;
            state.messageT = 3;
          }
        } else if (car.isPlayer) {
          state.message = car.lap === LAPS ? 'FINAL LAP' : `LAP ${car.lap}/${LAPS}`;
          state.messageT = 1.6;
        }
      }
      // Particles: drift smoke, wall sparks, off-track dust, skid marks.
      if (car.drift > 0.45 && Math.abs(car.speed) > 300) {
        state.smoke.push({ x: car.x - Math.cos(car.angle) * 16, y: car.y - Math.sin(car.angle) * 16, t: 0.7, r: 5 + random() * 5 });
        if (state.smoke.length > 220) state.smoke.shift();
        state.skid.push({ x: car.x, y: car.y, a: car.angle, t: 5 });
        if (state.skid.length > 400) state.skid.shift();
      }
      if (car.scraping && random() < 0.7) {
        state.sparks.push({ x: car.x, y: car.y, vx: (random() - 0.5) * 260, vy: (random() - 0.5) * 260, t: 0.35 });
        if (state.sparks.length > 120) state.sparks.shift();
      }
      if (car.offTrack && Math.abs(car.speed) > 200 && random() < 0.5) {
        state.dust.push({ x: car.x, y: car.y, t: 0.5, r: 4 + random() * 6 });
        if (state.dust.length > 120) state.dust.shift();
      }
    }
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) separateCars(cars[i], cars[j]);
    }
    for (const list of [state.smoke, state.sparks, state.dust]) {
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const p = list[i];
        p.t -= dt;
        if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; }
        if (p.t <= 0) list.splice(i, 1);
      }
    }
    for (let i = state.skid.length - 1; i >= 0; i -= 1) {
      state.skid[i].t -= dt;
      if (state.skid[i].t <= 0) state.skid.splice(i, 1);
    }
    updatePositions();
  }

  updatePositions();
  return { state, step, progressOf };
}

/** Format seconds as M:SS.mmm for lap times. */
export function formatTime(t) {
  if (t === null || t === undefined) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
