// All drawing: the pre-rendered track layer (grass, asphalt, kerbs, start gantry),
// the cars with a silhouette per body style, the HUD (lap, position, speed, minimap),
// the countdown lights and the title / results screens. Canvas only — the whole
// game, HUD included, is one canvas so a screenshot always shows the full game.
import { CARS, FIELD_SIZE, LAPS, PALETTE, SPEED_KMH, WORLD } from './config.js';
import { formatTime } from './race.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_RESULTS = 'results';

const VIEW_W = 1280;
const VIEW_H = 720;

/** Title-screen car cards, in view coordinates; input.js hit-tests these. */
export const CAR_CARDS = [
  { x: 190, y: 430, w: 280, h: 190 },
  { x: 500, y: 430, w: 280, h: 190 },
  { x: 810, y: 430, w: 280, h: 190 },
];

export function carCardAt(x, y) {
  for (let i = 0; i < CAR_CARDS.length; i += 1) {
    const c = CAR_CARDS[i];
    if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) return i;
  }
  return -1;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let trackLayer = null;
  let trackRef = null;

  function buildTrackLayer(track, random) {
    const layer = document.createElement('canvas');
    layer.width = WORLD.width;
    layer.height = WORLD.height;
    const g = layer.getContext('2d');
    // Grass with mown patches.
    g.fillStyle = PALETTE.grassA;
    g.fillRect(0, 0, WORLD.width, WORLD.height);
    for (let i = 0; i < 260; i += 1) {
      g.fillStyle = random() < 0.5 ? PALETTE.grassB : PALETTE.grassC;
      g.globalAlpha = 0.25 + random() * 0.3;
      const r = 40 + random() * 130;
      g.beginPath();
      g.ellipse(random() * WORLD.width, random() * WORLD.height, r, r * (0.5 + random() * 0.6), random() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    // Runoff gravel on the outside of the sharp corners.
    for (let i = 0; i < track.pts.length; i += 1) {
      if (Math.abs(track.curve[i]) > 0.0011) {
        const a = track.angle[i];
        const side = track.curve[i] > 0 ? 1 : -1;
        g.fillStyle = PALETTE.runoff;
        g.globalAlpha = 0.85;
        g.beginPath();
        g.arc(track.pts[i][0] - Math.sin(a) * side * (track.halfWidth + 26), track.pts[i][1] + Math.cos(a) * side * (track.halfWidth + 26), 46, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.globalAlpha = 1;
    // Trees kept clear of the asphalt.
    for (let i = 0; i < 170; i += 1) {
      const x = random() * WORLD.width;
      const y = random() * WORLD.height;
      let near = false;
      for (let s = 0; s < track.pts.length; s += 14) {
        const dx = track.pts[s][0] - x;
        const dy = track.pts[s][1] - y;
        if (dx * dx + dy * dy < 130 * 130) { near = true; break; }
      }
      if (near) continue;
      g.fillStyle = '#1d5c22';
      g.beginPath(); g.arc(x, y, 16 + random() * 10, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2f8f36';
      g.beginPath(); g.arc(x - 4, y - 4, 10 + random() * 7, 0, Math.PI * 2); g.fill();
    }
    // Asphalt ribbon.
    const path = new Path2D();
    track.pts.forEach((p, i) => { if (i === 0) path.moveTo(p[0], p[1]); else path.lineTo(p[0], p[1]); });
    path.closePath();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.strokeStyle = PALETTE.asphalt;
    g.lineWidth = track.halfWidth * 2;
    g.stroke(path);
    // Edge lines.
    g.strokeStyle = PALETTE.lineWhite;
    g.lineWidth = 4;
    g.stroke(path);
    g.strokeStyle = PALETTE.asphalt;
    g.lineWidth = track.halfWidth * 2 - 10;
    g.stroke(path);
    // Centre dashes.
    g.strokeStyle = 'rgba(232,230,223,0.55)';
    g.lineWidth = 3;
    g.setLineDash([26, 34]);
    g.stroke(path);
    g.setLineDash([]);
    // Red/white kerbs: dashed strokes along both edges where the road bends hard.
    g.lineJoin = 'round';
    g.lineCap = 'butt';
    for (const side of [-1, 1]) {
      for (let pass = 0; pass < 2; pass += 1) {
        g.strokeStyle = pass === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
        g.lineWidth = 13;
        g.setLineDash([24, 24]);
        g.lineDashOffset = pass === 0 ? 0 : 24;
        g.beginPath();
        let pen = false;
        for (let i = 0; i < track.pts.length; i += 1) {
          if (Math.abs(track.curve[i]) > 0.0008) {
            const a = track.angle[i];
            const ex = track.pts[i][0] - Math.sin(a) * side * (track.halfWidth + 5);
            const ey = track.pts[i][1] + Math.cos(a) * side * (track.halfWidth + 5);
            if (!pen) { g.moveTo(ex, ey); pen = true; }
            else g.lineTo(ex, ey);
          } else pen = false;
        }
        g.stroke();
      }
    }
    g.setLineDash([]);
    // Start/finish: checkered band across the track + gantry posts.
    const s0 = track.pts[0];
    const a0 = track.angle[0];
    g.save();
    g.translate(s0[0], s0[1]);
    g.rotate(a0);
    for (let r = -2; r < 2; r += 1) {
      for (let c = 0; c < 12; c += 1) {
        g.fillStyle = (r + c) % 2 === 0 ? '#f5f2ea' : '#141414';
        g.fillRect(-14 + r * 7, -track.halfWidth + c * (track.halfWidth * 2 / 12), 7, track.halfWidth * 2 / 12);
      }
    }
    g.restore();
    g.fillStyle = '#20242c';
    g.fillRect(s0[0] - Math.sin(a0) * (track.halfWidth + 16) - 8, s0[1] + Math.cos(a0) * (track.halfWidth + 16) - 8, 16, 16);
    g.fillRect(s0[0] + Math.sin(a0) * (track.halfWidth + 16) - 8, s0[1] - Math.cos(a0) * (track.halfWidth + 16) - 8, 16, 16);
    return layer;
  }

  function ensureTrackLayer(track, random) {
    if (trackRef !== track) {
      trackLayer = buildTrackLayer(track, random);
      trackRef = track;
    }
  }

  function drawCar(car) {
    const spec = car.spec;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(2, 3, 21, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wheels.
    ctx.fillStyle = '#0c0e11';
    const wheelY = 10;
    const wheelX = car.spec.silhouette === 'longnose' ? [13, -13] : [12, -12];
    for (const wx of wheelX) for (const wy of [-wheelY, wheelY]) ctx.fillRect(wx - 6, wy - 3, 12, 6);
    // Body by silhouette: wedge (pointed nose), hatch (short tail, tall roof),
    // longnose (long hood, cabin set back).
    ctx.fillStyle = spec.body;
    ctx.strokeStyle = spec.trim;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (spec.silhouette === 'wedge') {
      ctx.moveTo(21, 0); ctx.lineTo(10, -9); ctx.lineTo(-14, -9); ctx.lineTo(-18, -6);
      ctx.lineTo(-18, 6); ctx.lineTo(-14, 9); ctx.lineTo(10, 9); ctx.closePath();
    } else if (spec.silhouette === 'hatch') {
      ctx.moveTo(16, -8); ctx.quadraticCurveTo(19, 0, 16, 8); ctx.lineTo(-14, 9);
      ctx.quadraticCurveTo(-19, 0, -14, -9); ctx.closePath();
    } else {
      ctx.moveTo(22, -6); ctx.lineTo(6, -9); ctx.lineTo(-10, -9); ctx.lineTo(-17, -6);
      ctx.lineTo(-17, 6); ctx.lineTo(-10, 9); ctx.lineTo(6, 9); ctx.lineTo(22, 6); ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    // Cabin + windshield.
    ctx.fillStyle = 'rgba(16,24,34,0.9)';
    if (spec.silhouette === 'wedge') { ctx.fillRect(-6, -6, 12, 12); }
    else if (spec.silhouette === 'hatch') { ctx.fillRect(-8, -6, 13, 12); }
    else { ctx.fillRect(-8, -6, 11, 12); }
    ctx.fillStyle = spec.accent;
    ctx.fillRect(-4, -8, 3, 16);
    // Brake light glow when slowing hard is painted by the caller via scrape flag.
    ctx.restore();
    // Name tag above rivals, so the field reads at a glance.
    if (!car.isPlayer) {
      ctx.save();
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(10,14,20,0.75)';
      const w = ctx.measureText(car.name).width + 10;
      ctx.fillRect(car.x - w / 2, car.y - 34, w, 15);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(car.name, car.x, car.y - 22);
      ctx.restore();
    }
  }

  function drawParticles(race) {
    // Skid marks.
    ctx.save();
    for (const s of race.skid) {
      ctx.globalAlpha = Math.min(0.7, s.t / 5);
      ctx.strokeStyle = '#141414';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(s.x - Math.cos(s.a) * 14, s.y - Math.sin(s.a) * 14);
      ctx.lineTo(s.x + Math.cos(s.a) * 14, s.y + Math.sin(s.a) * 14);
      ctx.stroke();
    }
    ctx.restore();
    for (const p of race.smoke) {
      ctx.globalAlpha = Math.min(0.45, p.t);
      ctx.fillStyle = '#e8e8e8';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.6 - p.t), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const p of race.dust) {
      ctx.globalAlpha = Math.min(0.5, p.t);
      ctx.fillStyle = '#c9b183';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const p of race.sparks) {
      ctx.globalAlpha = Math.min(1, p.t * 3);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
  }

  function drawMinimap(track, cars, player) {
    const mw = 210;
    const mh = 150;
    const x0 = VIEW_W - mw - 18;
    const y0 = VIEW_H - mh - 18;
    panel(x0 - 8, y0 - 8, mw + 16, mh + 16);
    const sx = mw / WORLD.width;
    const sy = mh / WORLD.height;
    ctx.save();
    ctx.translate(x0, y0);
    ctx.strokeStyle = '#e8e6df';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p[0] * sx, p[1] * sy); else ctx.lineTo(p[0] * sx, p[1] * sy); });
    ctx.closePath();
    ctx.stroke();
    for (const car of cars) {
      ctx.fillStyle = car.isPlayer ? '#ffd166' : car.spec.body;
      ctx.beginPath();
      ctx.arc(car.x * sx, car.y * sy, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) { ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5; ctx.stroke(); }
    }
    ctx.restore();
  }

  function drawHUD(race, carIndex) {
    const r = race.state;
    const p = r.player;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    // Top-left: lap, position, race time.
    panel(18, 16, 250, 108);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(p.lap, LAPS)}/${LAPS}`, 34, 52);
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = p.position <= 3 ? PALETTE.gold : PALETTE.text;
    ctx.fillText(`P${p.position} / ${FIELD_SIZE}`, 34, 82);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(formatTime(r.time), 34, 106);
    // Top-right: speed readout + gear-ish bar.
    panel(VIEW_W - 218, 16, 200, 108);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(String(Math.round(Math.abs(p.speed) * SPEED_KMH)), VIEW_W - 66, 66);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('km/h', VIEW_W - 34, 66);
    const ratio = Math.min(1, Math.abs(p.speed) / p.spec.topSpeed);
    ctx.fillStyle = '#2a313c';
    ctx.fillRect(VIEW_W - 202, 88, 168, 10);
    ctx.fillStyle = ratio > 0.92 ? '#ff5a3c' : PALETTE.gold;
    ctx.fillRect(VIEW_W - 202, 88, 168 * ratio, 10);
    ctx.textAlign = 'left';
    // Bottom-left: car name, best lap, drift callout.
    panel(18, VIEW_H - 84, 300, 66);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(CARS[carIndex].name, 34, VIEW_H - 52);
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`BEST LAP  ${formatTime(p.bestLap)}`, 34, VIEW_H - 30);
    if (p.drift > 0.45) {
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillStyle = '#ffb703';
      ctx.fillText('DRIFT!', 330, VIEW_H - 40);
    }
    if (p.scraping) {
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillStyle = '#ff5a3c';
      ctx.fillText('WALL!', 330, VIEW_H - 40);
    }
    drawMinimap(r.track, r.cars, p);
    // Centre message (GO!, FINAL LAP, FINISH).
    if (r.messageT > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, r.messageT);
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(10,14,20,0.7)';
      const w = ctx.measureText(r.message).width + 48;
      ctx.fillRect(VIEW_W / 2 - w / 2, 138, w, 62);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(r.message, VIEW_W / 2, 182);
      ctx.restore();
    }
  }

  function drawCountdown(race) {
    const r = race.state;
    if (r.phase !== 'countdown' && r.goFlash <= 0) return;
    const cx = VIEW_W / 2;
    const cy = 120;
    ctx.save();
    panel(cx - 150, cy - 44, 300, 88);
    for (let i = 0; i < 3; i += 1) {
      const lit = r.phase === 'countdown' ? (3.2 - r.countdown) > i : false;
      ctx.fillStyle = lit ? '#ff3b30' : '#3a2020';
      ctx.beginPath();
      ctx.arc(cx - 90 + i * 90, cy, 30, 0, Math.PI * 2);
      ctx.fill();
      if (lit) { ctx.strokeStyle = '#ff8a80'; ctx.lineWidth = 3; ctx.stroke(); }
    }
    if (r.goFlash > 0) {
      ctx.globalAlpha = r.goFlash;
      ctx.font = 'bold 52px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7ee787';
      ctx.fillText('GO!', cx, cy + 150);
    }
    ctx.restore();
  }

  function drawTitle(race, carIndex, best) {
    const r = race.state;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('EMBER RIDGE', VIEW_W / 2, 120);
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('G R A N D   P R I X', VIEW_W / 2, 162);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('3 laps · 8 cars · one hairpin that punishes late braking', VIEW_W / 2, 196);
    ctx.fillText('Pick your car — click a card, or press 1 / 2 / 3', VIEW_W / 2, 224);
    for (let i = 0; i < CARS.length; i += 1) {
      const c = CAR_CARDS[i];
      const car = CARS[i];
      ctx.fillStyle = i === carIndex ? 'rgba(255,209,102,0.16)' : 'rgba(12,16,22,0.8)';
      ctx.beginPath();
      ctx.roundRect(c.x, c.y, c.w, c.h, 12);
      ctx.fill();
      ctx.strokeStyle = i === carIndex ? PALETTE.gold : '#39424f';
      ctx.lineWidth = i === carIndex ? 3 : 1.5;
      ctx.stroke();
      // Silhouette preview, drawn big.
      ctx.save();
      ctx.translate(c.x + c.w / 2, c.y + 62);
      ctx.scale(2.6, 2.6);
      ctx.rotate(0);
      ctx.fillStyle = car.body;
      ctx.strokeStyle = car.trim;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (car.silhouette === 'wedge') {
        ctx.moveTo(21, 0); ctx.lineTo(10, -9); ctx.lineTo(-14, -9); ctx.lineTo(-18, -6);
        ctx.lineTo(-18, 6); ctx.lineTo(-14, 9); ctx.lineTo(10, 9); ctx.closePath();
      } else if (car.silhouette === 'hatch') {
        ctx.moveTo(16, -8); ctx.quadraticCurveTo(19, 0, 16, 8); ctx.lineTo(-14, 9);
        ctx.quadraticCurveTo(-19, 0, -14, -9); ctx.closePath();
      } else {
        ctx.moveTo(22, -6); ctx.lineTo(6, -9); ctx.lineTo(-10, -9); ctx.lineTo(-17, -6);
        ctx.lineTo(-17, 6); ctx.lineTo(-10, 9); ctx.lineTo(6, 9); ctx.lineTo(22, 6); ctx.closePath();
      }
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(16,24,34,0.9)';
      ctx.fillRect(-6, -6, 12, 12);
      ctx.fillStyle = car.accent;
      ctx.fillRect(-4, -8, 3, 16);
      ctx.restore();
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(car.name, c.x + c.w / 2, c.y + 128);
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(car.tag, c.x + c.w / 2, c.y + 152);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText(`TOP ${Math.round(car.topSpeed * SPEED_KMH)} km/h`, c.x + c.w / 2, c.y + 174);
    }
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('W / ↑ accelerate · S / ↓ brake & reverse · A D / ← → steer · SPACE handbrake drift · P pause · M mute', VIEW_W / 2, 662);
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('ENTER or click a car to race', VIEW_W / 2, 690);
    if (best) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(`BEST FINISH  P${best.position} — ${formatTime(best.time)}`, VIEW_W / 2, 252);
    }
    ctx.restore();
  }

  function drawResults(race, best) {
    const r = race.state;
    const p = r.player;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 18, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText(`P${p.position} — RACE COMPLETE`, VIEW_W / 2, 130);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText(`Total  ${formatTime(p.finishTime)}      Best lap  ${formatTime(p.bestLap)}`, VIEW_W / 2, 176);
    const order = [...r.cars].sort((a, b) => (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity));
    ctx.font = '18px system-ui, sans-serif';
    order.forEach((car, i) => {
      const y = 224 + i * 34;
      ctx.fillStyle = car.isPlayer ? PALETTE.gold : PALETTE.text;
      ctx.textAlign = 'left';
      ctx.fillText(`${i + 1}.`, 470, y);
      ctx.fillText(car.name, 520, y);
      ctx.textAlign = 'right';
      ctx.fillText(formatTime(car.finishTime), 810, y);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('Press R or click to race again — same car, new grid', VIEW_W / 2, 540);
    ctx.restore();
  }

  function draw(race, screen, carIndex, best, random) {
    const r = race.state;
    ensureTrackLayer(r.track, random);
    const focus = screen === SCREEN_TITLE ? r.cars[0] : r.player;
    const camX = Math.max(VIEW_W / 2, Math.min(WORLD.width - VIEW_W / 2, focus.x));
    const camY = Math.max(VIEW_H / 2, Math.min(WORLD.height - VIEW_H / 2, focus.y));
    ctx.fillStyle = PALETTE.sky;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.translate(VIEW_W / 2 - camX, VIEW_H / 2 - camY);
    ctx.drawImage(trackLayer, 0, 0);
    drawParticles(r);
    // Draw far cars first so the player sits on top in a pack.
    const sorted = [...r.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const car of sorted) drawCar(car);
    ctx.restore();
    if (screen === SCREEN_TITLE) drawTitle(race, carIndex, best);
    else if (screen === SCREEN_RESULTS) drawResults(race, best);
    else {
      drawHUD(race, carIndex);
      drawCountdown(race);
    }
  }

  return { draw, VIEW_W, VIEW_H };
}
