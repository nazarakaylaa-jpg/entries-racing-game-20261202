// Staged screenshot scenes for ?shot=<name>&seed=N: each one builds a race, drives
// it forward a fixed number of steps with a scripted input, paints one frame and
// sets window.__shotReady. The shots are real renders of the game's own code.
//   grid   — the start grid under red lights, the whole field in frame
//   race   — mid-race through the hairpin, player drifting, field close
//   drift  — the esses at speed, smoke and skid marks behind the player
//   finish — lap 3, the player crossing the checkered start/finish line
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createRace } from './race.js';
import { driveAI } from './ai.js';

function advance(race, steps, playerInput) {
  for (let i = 0; i < steps; i += 1) {
    const input = playerInput ? playerInput(race.state, i) : { throttle: 1, brake: 0, steer: 0 };
    race.step(input, STEP);
  }
}

function skipCountdown(race) {
  race.state.phase = 'race';
  race.state.countdown = 0;
}

export function stageShot(name, random, carIndex) {
  const seed = 7;
  const race = createRace(createRandom(seed), carIndex);
  if (name === 'grid') {
    // Lights still red, cars on the grid, camera on the player at the back.
    race.state.countdown = 2.4;
    return { race, screen: 'play' };
  }
  if (name === 'race') {
    skipCountdown(race);
    // Flat-out AI driving; the pack is still close and the player is braking
    // into the hairpin — the frame that sells the race.
    advance(race, 60 * 26, (s) => {
      const p = s.player;
      const ai = driveAI(p, s.track, STEP, p.progress);
      return { throttle: 1, brake: 0, steer: ai.steer };
    });
    return { race, screen: 'play' };
  }
  if (name === 'drift') {
    skipCountdown(race);
    advance(race, 60 * 34, (s) => {
      const p = s.player;
      const ai = driveAI(p, s.track, STEP, p.progress);
      return { throttle: 1, brake: 0, steer: ai.steer };
    });
    // Force a visible drift state for the frame.
    race.state.player.drift = 0.8;
    return { race, screen: 'play' };
  }
  if (name === 'finish') {
    skipCountdown(race);
    // Drive the player to the end of lap 3 and freeze just past the line.
    let guard = 0;
    while (race.state.player.lap <= 3 && guard < 60 * 240) {
      const p = race.state.player;
      const ai = driveAI(p, race.state.track, STEP, p.progress);
      race.step({ throttle: 1, brake: 0, steer: ai.steer }, STEP);
      guard += 1;
    }
    race.state.message = 'FINISH';
    race.state.messageT = 2;
    race.state.player.drift = 0;
    return { race, screen: 'play' };
  }
  // Unknown name: the title screen, which is also a fair cover fallback.
  return { race, screen: 'title' };
}
