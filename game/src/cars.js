// One car: position, heading, speed and the drift state. step() is shared by the
// player and the AI — the only difference is who fills in throttle/steer/brake.
// The model is a simple bicycle-ish car: forward drive, steering that bites less as
// speed rises, lateral grip that bleeds off into a slide when the wheel is cranked
// at speed, and a wall that scrapes rather than stops the car dead.
import { TRACK_HALF_WIDTH } from './config.js';
import { lateralOffset, nearestSample } from './track.js';

export function createCar(spec, x, y, angle) {
  return {
    spec, x, y, angle, speed: 0,
    // Velocity split into forward and lateral parts, so a slide is visible.
    vx: 0, vy: 0,
    drift: 0, offTrack: false, scraping: false,
    steerVisual: 0, sample: 0, s: 0, progress: 0,
  };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export function stepCar(car, input, dt, track) {
  const spec = car.spec;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  // Decompose velocity into forward and lateral components.
  let fwd = car.vx * fx + car.vy * fy;
  let lat = -car.vx * fy + car.vy * fx;

  // Throttle / brake / reverse.
  if (input.throttle > 0) fwd += spec.accel * input.throttle * dt;
  if (input.brake > 0) {
    if (fwd > 20) fwd -= spec.brake * input.brake * dt;
    else fwd -= spec.accel * 0.55 * input.brake * dt; // reverse
  }
  if (!input.throttle && !input.brake) fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), 140 * dt);
  fwd = Math.max(-220, Math.min(spec.topSpeed, fwd));

  // Steering: sharper at low speed, and a hard wheel at speed starts a drift.
  const speedRatio = Math.min(1, Math.abs(fwd) / spec.topSpeed);
  const steerAuthority = spec.turn * (1 - 0.55 * speedRatio);
  const steer = input.steer * steerAuthority;
  const wantDrift = Math.abs(input.steer) > 0.75 && Math.abs(fwd) > 380;
  car.drift = Math.max(0, Math.min(1, car.drift + (wantDrift ? dt * 2.2 : -dt * 3)));
  const grip = spec.grip * (1 - 0.62 * car.drift);
  car.angle += steer * dt * Math.sign(fwd || 1) * (1 + 0.35 * car.drift);
  car.steerVisual += (input.steer - car.steerVisual) * Math.min(1, dt * 10);

  // Lateral velocity decays with grip; a drift keeps it alive, so the tail steps out.
  lat *= Math.exp(-grip * dt);
  lat += Math.sin(steer * dt) * fwd * 0.55 * car.drift;

  // Recompose velocity in the new heading.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * fwd - nfy * lat;
  car.vy = nfy * fwd + nfx * lat;
  car.speed = Math.hypot(car.vx, car.vy);
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Track limits: off the asphalt the car drags; past the runoff it scrapes the wall.
  const near = nearestSample(track, car.x, car.y);
  car.sample = near.index;
  const off = lateralOffset(track, near.index, car.x, car.y);
  car.offTrack = Math.abs(off) > TRACK_HALF_WIDTH;
  car.scraping = false;
  if (car.offTrack) {
    car.vx *= Math.exp(-0.9 * dt);
    car.vy *= Math.exp(-0.9 * dt);
    if (Math.abs(off) > TRACK_HALF_WIDTH + 30) {
      car.scraping = true;
      const push = Math.abs(off) - (TRACK_HALF_WIDTH + 30);
      const nx = -Math.sin(track.angle[near.index]) * Math.sign(off);
      const ny = Math.cos(track.angle[near.index]) * Math.sign(off);
      car.x -= nx * push;
      car.y -= ny * push;
      car.vx *= 0.985;
      car.vy *= 0.985;
    }
  }
  car.s = track.dist[near.index];
  return car;
}

/** Push two overlapping cars apart so the field can rub without stacking. */
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 34;
  if (d > 0.01 && d < min) {
    const push = (min - d) / 2;
    const nx = dx / d;
    const ny = dy / d;
    a.x -= nx * push; a.y -= ny * push;
    b.x += nx * push; b.y += ny * push;
    const tmpVx = a.vx; const tmpVy = a.vy;
    a.vx = a.vx * 0.92 + b.vx * 0.08; a.vy = a.vy * 0.92 + b.vy * 0.08;
    b.vx = b.vx * 0.92 + tmpVx * 0.08; b.vy = b.vy * 0.92 + tmpVy * 0.08;
  }
}
