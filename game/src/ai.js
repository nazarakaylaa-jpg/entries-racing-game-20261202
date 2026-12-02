// The AI driver: chase a point ahead on the centreline, brake for the corner it can
// see coming, and rubber-band gently so the field stays close for a whole race —
// a rival that falls behind finds a little extra pace, one that pulls away eases off.
import { maxCurveAhead, pointAhead } from './track.js';

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export function driveAI(car, track, dt, playerProgress) {
  const spec = car.spec;
  const speed = Math.max(0, car.speed);
  const lookahead = 90 + speed * 0.42;
  const target = pointAhead(track, car.s, lookahead);
  const wantAngle = Math.atan2(target.y - car.y, target.x - car.x);
  let steer = wrapAngle(wantAngle - car.angle) / 0.5;
  steer = Math.max(-1, Math.min(1, steer));

  // Corner speed from the sharpest bend ahead: v = sqrt(a_lat / curvature).
  const curve = maxCurveAhead(track, car.s, 140 + speed * 0.5);
  let cornerSpeed = spec.topSpeed;
  if (curve > 0.0003) cornerSpeed = Math.min(cornerSpeed, Math.sqrt(3.1 / curve));
  cornerSpeed *= spec.skill;

  // Rubber band: within ~10% either way, keyed to the player's progress.
  const gap = playerProgress - car.progress;
  const band = Math.max(-0.09, Math.min(0.11, gap / 9000));
  cornerSpeed *= 1 + band;

  let throttle = 0;
  let brake = 0;
  if (speed < cornerSpeed) throttle = 1;
  else if (speed > cornerSpeed + 40) brake = 1;
  // A hard steer at speed is a drift, not a spin: ease off instead of braking.
  if (Math.abs(steer) > 0.85 && speed > 480) throttle = 0.4;
  return { throttle, brake, steer };
}
