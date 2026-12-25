// Sky and landscape. Drawing them shape by shape every frame was the biggest cost in the game, so each
// scrolling layer is painted once into an off-screen strip and then only moved. A strip is repainted only when
// the day/night tint changes noticeably.
import { W, H, GROUND_Y } from './logic.js';
import { skyColors, darkness, glow, sunHeight, clamp01 } from './daynight.js';

const TAU = Math.PI * 2;
const TINT_STEPS = 32; // how finely dusk and night are graded
const REPAINTS_PER_FRAME = 2; // spread repainting over frames so a tint change never causes a hitch
let night = 0; // darkness of the strip being painted (lights the temple windows)
let budget = 0;

const STARS = Array.from({ length: 70 }, (_, i) => {
  const r = (n) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
  return { x: r(1) * W, y: r(2) * (GROUND_Y - 190), s: 0.6 + r(3) * 1.4, ph: r(4) * 6.28 };
});

function canvasOf(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

// ---------- sky ----------

let sky = null;
let skyKey = -1;

function bodies(phase) {
  const h = sunHeight(phase);
  return { sunY: 120 + (1 - h) * 230, moonY: 120 + (1 + h) * 230 };
}

function paintSky(c, phase) {
  const sc = skyColors(phase);
  const g = c.createLinearGradient(0, 0, 0, GROUND_Y);
  g.addColorStop(0, sc.top);
  g.addColorStop(0.55, sc.mid);
  g.addColorStop(1, sc.bot);
  c.fillStyle = g;
  c.fillRect(0, 0, W, GROUND_Y);

  const { sunY, moonY } = bodies(phase);
  // sun: rises and sets along a vertical arc, turning orange near the horizon
  if (sunY < GROUND_Y - 40) {
    const warm = clamp01(glow(phase) * 1.2);
    c.fillStyle = `rgba(255,${Math.round(235 - 110 * warm)},${Math.round(170 - 110 * warm)},0.3)`;
    c.beginPath(); c.arc(720, sunY, 120, 0, TAU); c.fill();
    c.fillStyle = `rgb(255,${Math.round(244 - 80 * warm)},${Math.round(190 - 100 * warm)})`;
    c.beginPath(); c.arc(720, sunY, 62, 0, TAU); c.fill();
  }
  // moon: opposite arc, with soft glow and craters
  if (moonY < GROUND_Y - 40) {
    c.fillStyle = 'rgba(200,220,255,0.18)';
    c.beginPath(); c.arc(250, moonY, 78, 0, TAU); c.fill();
    c.fillStyle = '#f1f0e0';
    c.beginPath(); c.arc(250, moonY, 40, 0, TAU); c.fill();
    c.fillStyle = 'rgba(160,160,140,0.35)';
    for (const [dx, dy, r] of [[-12, -8, 8], [10, 6, 10], [-4, 16, 5]]) { c.beginPath(); c.arc(250 + dx, moonY + dy, r, 0, TAU); c.fill(); }
  }
}

function drawSky(c, t, phase) {
  const key = Math.round(phase * 600);
  if (key !== skyKey) {
    sky ??= canvasOf(W, GROUND_Y);
    paintSky(sky.getContext('2d'), phase);
    skyKey = key;
  }
  c.drawImage(sky, 0, 0);

  const dark = darkness(phase);
  if (dark > 0.05) { // twinkling stars, not drawn over the moon
    const { moonY } = bodies(phase);
    c.fillStyle = '#fff';
    for (const st of STARS) {
      if (Math.abs(st.x - 250) < 44 && Math.abs(st.y - moonY) < 44) continue;
      c.globalAlpha = dark * (0.5 + 0.5 * Math.sin(t * 2 + st.ph));
      c.fillRect(st.x, st.y, st.s, st.s);
    }
    c.globalAlpha = 1;
  }

  // birds by day, fading out as night falls
  if (dark < 0.98) {
    c.strokeStyle = '#3d2410';
    c.globalAlpha = 1 - dark;
    c.lineWidth = 2;
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const bx = ((i * 260 + t * 22) % (W + 100)) - 50;
      const by = 70 + i * 28 + Math.sin(t * 2 + i) * 6;
      const f = Math.sin(t * 9 + i) * 5;
      c.moveTo(bx - 10, by + f);
      c.quadraticCurveTo(bx - 4, by - 5, bx, by);
      c.quadraticCurveTo(bx + 4, by - 5, bx + 10, by + f);
    }
    c.stroke();
    c.globalAlpha = 1;
  }
}

// ---------- landscape ----------

function drawGopuram(c, x, base, s) {
  // Dravidian temple tower: stacked, narrowing tiers with a row of kalasams on top
  const tiers = 7;
  const baseW = 150 * s;
  const tierH = 24 * s;
  c.save();
  c.translate(x, base);
  for (let i = 0; i < tiers; i++) {
    const w = baseW * (1 - i * 0.11);
    const y = -(i + 1) * tierH;
    c.fillStyle = i % 2 ? '#b5502d' : '#9c3f22';
    c.fillRect(-w / 2, y, w, tierH);
    c.fillStyle = '#e8c07a';
    c.fillRect(-w / 2, y, w, 3 * s);
    // little windows
    c.fillStyle = night > 0.15 ? `rgba(255,205,100,${0.35 + 0.65 * night})` : '#5a1f10';
    const n = Math.max(2, 6 - i);
    for (let k = 0; k < n; k++) {
      c.fillRect(-w / 2 + ((k + 0.5) * w) / n - 4 * s, y + 8 * s, 8 * s, 11 * s);
    }
  }
  const top = -tiers * tierH;
  c.fillStyle = '#7a2d16';
  c.beginPath();
  c.moveTo(-baseW * 0.23, top);
  c.quadraticCurveTo(0, top - 34 * s, baseW * 0.23, top);
  c.closePath();
  c.fill();
  c.fillStyle = '#f2c14e';
  for (const dx of [-16, 0, 16]) {
    c.beginPath();
    c.arc(dx * s, top - 22 * s, 4 * s, 0, TAU);
    c.fill();
    c.fillRect(dx * s - 1, top - 30 * s, 2, 8 * s);
  }
  // entrance
  c.fillStyle = '#2d0f08';
  c.fillRect(-14 * s, -34 * s, 28 * s, 34 * s);
  c.restore();
}

function drawPalm(c, x, base, h, sway) {
  c.save();
  c.translate(x, base);
  c.strokeStyle = '#6b4423';
  c.lineWidth = 9;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(10 + sway, -h * 0.5, 4 + sway * 1.5, -h);
  c.stroke();
  c.strokeStyle = '#8a5a30';
  c.lineWidth = 2;
  for (let i = 1; i < 8; i++) {
    const yy = -(h * i) / 8;
    c.beginPath();
    c.moveTo(-5 + sway * 0.3, yy);
    c.lineTo(8 + sway * 0.3, yy - 3);
    c.stroke();
  }
  c.translate(4 + sway * 1.5, -h);
  c.fillStyle = '#2f7d32';
  c.strokeStyle = '#256628';
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI + (i / 7) * Math.PI;
    c.save();
    c.rotate(a + Math.sin(sway + i) * 0.04);
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(34, -22, 78, 12);
    c.quadraticCurveTo(34, -6, 0, 0);
    c.fill();
    c.restore();
  }
  c.fillStyle = '#5a3a1c';
  c.beginPath();
  c.arc(-4, 6, 6, 0, TAU);
  c.arc(6, 8, 6, 0, TAU);
  c.fill();
  c.restore();
}

function paintHills(c, width) {
  c.fillStyle = '#c78a4d';
  for (let x = 0; x < width; x += 480) {
    c.beginPath();
    c.moveTo(x, GROUND_Y - 60);
    c.quadraticCurveTo(x + 120, GROUND_Y - 200, x + 240, GROUND_Y - 90);
    c.quadraticCurveTo(x + 360, GROUND_Y - 170, x + 480, GROUND_Y - 60);
    c.closePath();
    c.fill();
  }
}

function paintTemples(c, width) {
  for (let x = 0; x < width; x += 900) {
    drawGopuram(c, x + 300, GROUND_Y - 36, 1.15);
    drawGopuram(c, x + 780, GROUND_Y - 36, 0.7);
  }
}

function paintPaddy(c, width) {
  // paddy field band behind the road
  c.fillStyle = '#7bb342';
  c.fillRect(0, GROUND_Y - 30, width, 40);
  c.fillStyle = '#9ccc65';
  for (let x = 0; x < width; x += 60) c.fillRect(x, GROUND_Y - 30, 28, 40);
  c.fillStyle = '#558b2f';
  for (let x = 10; x < width; x += 60) {
    c.beginPath();
    c.moveTo(x, GROUND_Y - 22);
    c.lineTo(x + 3, GROUND_Y - 38);
    c.lineTo(x + 6, GROUND_Y - 22);
    c.fill();
  }
}

function paintRoad(c, width) {
  c.fillStyle = '#c1844a';
  c.fillRect(0, GROUND_Y, width, H - GROUND_Y);
  c.fillStyle = '#a86d3a';
  c.fillRect(0, GROUND_Y, width, 8);
  // dust specks
  c.fillStyle = '#9a6234';
  for (let x = 0; x < width; x += 140) {
    c.fillRect(x, GROUND_Y + 34, 46, 5);
    c.fillRect(x + 70, GROUND_Y + 62, 30, 4);
  }
}

function paintBorder(c, width) {
  // kolam-style border at the bottom
  c.fillStyle = '#fff8e1';
  c.fillRect(0, H - 30, width, 30);
  c.fillStyle = '#d32f2f';
  c.fillRect(0, H - 30, width, 4);
  for (let x = 0; x < width; x += 48) {
    c.fillStyle = '#d32f2f';
    c.beginPath();
    c.moveTo(x + 24, H - 24);
    c.lineTo(x + 36, H - 15);
    c.lineTo(x + 24, H - 6);
    c.lineTo(x + 12, H - 15);
    c.closePath();
    c.fill();
    c.fillStyle = '#fff8e1';
    c.beginPath();
    c.arc(x + 24, H - 15, 3, 0, TAU);
    c.fill();
  }
}

// ---------- cached strips ----------

/** A piece of scenery covering rows `top`..`top + h`; `paint` draws it in screen coordinates. */
const piece = (w, top, h, paint) => ({ w, top, h, paint: (c) => paint(c, w), canvas: null, key: '' });

/** A layer that repeats every `period` px and moves at `speed` times the road. */
const strip = (period, speed, top, h, paint) => ({ period, speed, ...piece(W + period, top, h, paint) });

const HILLS = strip(480, 0.05, GROUND_Y - 210, 160, paintHills);
const TEMPLES = strip(900, 0.15, GROUND_Y - 290, 260, paintTemples);
const PADDY = strip(60, 0.7, GROUND_Y - 40, 50, paintPaddy);
const ROAD = strip(140, 1, GROUND_Y, H - 30 - GROUND_Y, paintRoad);
const BORDER = strip(48, 1, H - 30, 30, paintBorder);

const PALM_GAP = 330;
const PALMS = Array.from({ length: 5 }, (_, k) => {
  const height = 170 + k * 14;
  return { height, ...piece(200, -height - 90, height + 100, (c) => drawPalm(c, 100, 0, height, 0)) };
});

/** The strip's canvas, repainted first if the tint has moved on. */
function ready(p, tint) {
  if (p.key === tint.key || (p.canvas && budget <= 0)) return p.canvas;
  budget--;
  p.canvas ??= canvasOf(p.w, p.h);
  const c = p.canvas.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, p.w, p.h);
  c.translate(0, -p.top);
  night = tint.night;
  p.paint(c);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-atop'; // tint only what was painted, never the sky behind
  if (tint.night > 0) { c.fillStyle = `rgba(14,24,84,${0.62 * tint.night})`; c.fillRect(0, 0, p.w, p.h); }
  if (tint.warm > 0) { c.fillStyle = `rgba(255,100,40,${0.2 * tint.warm})`; c.fillRect(0, 0, p.w, p.h); }
  p.key = tint.key;
  return p.canvas;
}

function scroll(c, s, dist, tint) {
  const off = -Math.round((dist * s.speed) % s.period);
  c.drawImage(ready(s, tint), off, s.top);
}

function drawPalms(c, dist, t, tint) {
  const travelled = dist * 0.4;
  const first = Math.floor(travelled / PALM_GAP);
  for (let n = 0; n * PALM_GAP < W + 2 * PALM_GAP; n++) {
    const id = first + n; // fixed per tree, so a palm keeps its height while it crosses the screen
    const x = Math.round((id - 1) * PALM_GAP + 110 - travelled);
    if (x < -100 || x > W + 100) continue;
    const palm = PALMS[(((id * 37) % 5) + 5) % 5];
    c.save();
    c.translate(x, GROUND_Y - 22);
    c.rotate(Math.sin(t * 1.5 + id) * 0.022); // sway in the breeze
    c.drawImage(ready(palm, tint), -100, palm.top);
    c.restore();
  }
}

/** Draws the whole background for this frame. `settle` repaints every out-of-date strip at once. */
export function drawScenery(c, dist, t, phase, settle = false) {
  const step = (v) => Math.round(v * TINT_STEPS) / TINT_STEPS;
  const dark = step(darkness(phase));
  const warm = step(glow(phase) * (1 - darkness(phase) * 0.6));
  const tint = { night: dark, warm, key: `${dark}:${warm}` };
  budget = settle ? Infinity : REPAINTS_PER_FRAME;
  drawSky(c, t, phase);
  scroll(c, HILLS, dist, tint);
  scroll(c, TEMPLES, dist, tint);
  drawPalms(c, dist, t, tint);
  scroll(c, PADDY, dist, tint);
  scroll(c, ROAD, dist, tint);
  scroll(c, BORDER, dist, tint);
}
