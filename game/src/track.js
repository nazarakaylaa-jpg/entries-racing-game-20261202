// The track: a closed Catmull-Rom loop through TRACK_POINTS, sampled into a dense
// centreline with a cumulative distance at every sample. Everything a car needs —
// where the road is, which way it points, how sharp it is ahead, how far along a car
// has travelled — comes from this module and nothing else.
import { TRACK_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const n = TRACK_POINTS.length;
  const pts = [];
  const per = TRACK_SAMPLES / n;
  for (let i = 0; i < n; i += 1) {
    const p0 = TRACK_POINTS[(i - 1 + n) % n];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % n];
    const p3 = TRACK_POINTS[(i + 2) % n];
    const count = Math.round(per);
    for (let j = 0; j < count; j += 1) pts.push(catmullRom(p0, p1, p2, p3, j / count));
  }
  // Cumulative distance along the loop, plus a tangent and curvature per sample.
  const dist = new Float64Array(pts.length + 1);
  for (let i = 1; i <= pts.length; i += 1) {
    const a = pts[i - 1];
    const b = pts[i % pts.length];
    dist[i] = dist[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const total = dist[pts.length];
  const angle = new Float64Array(pts.length);
  const curve = new Float64Array(pts.length);
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[(i - 1 + pts.length) % pts.length];
    const b = pts[(i + 1) % pts.length];
    angle[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const a0 = Math.atan2(pts[i][1] - a[1], pts[i][0] - a[0]);
    const a1 = Math.atan2(b[1] - pts[i][1], b[0] - pts[i][0]);
    let d = a1 - a0;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    curve[i] = d / Math.max(1, dist[i + 1] - dist[i]);
  }
  return { pts, dist, total, angle, curve, halfWidth: TRACK_HALF_WIDTH };
}

/** Nearest centreline sample to (x, y); brute force is cheap at 720 samples. */
export function nearestSample(track, x, y) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < track.pts.length; i += 1) {
    const dx = track.pts[i][0] - x;
    const dy = track.pts[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, distance: Math.sqrt(bestD) };
}

/** Signed lateral offset from the centreline at sample i: + is left of travel. */
export function lateralOffset(track, i, x, y) {
  const a = track.angle[i];
  const dx = x - track.pts[i][0];
  const dy = y - track.pts[i][1];
  return -dx * Math.sin(a) + dy * Math.cos(a);
}

/** Centreline point `ahead` metres (px) past distance s, with its angle and curvature. */
export function pointAhead(track, s, ahead) {
  const wrapped = ((s + ahead) % track.total + track.total) % track.total;
  let lo = 0;
  let hi = track.pts.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.dist[mid + 1] < wrapped) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.min(lo, track.pts.length - 1);
  return { x: track.pts[i][0], y: track.pts[i][1], angle: track.angle[i], curve: track.curve[i], index: i };
}

/** Sharpest |curvature| in the next `ahead` px past distance s. */
export function maxCurveAhead(track, s, ahead) {
  let max = 0;
  const steps = 24;
  for (let k = 0; k < steps; k += 1) {
    const p = pointAhead(track, s, (ahead * k) / steps);
    if (Math.abs(p.curve) > max) max = Math.abs(p.curve);
  }
  return max;
}
