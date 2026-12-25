// Canvas renderer: everything is drawn procedurally, so there are no image assets to load.
import { W, H, GROUND_Y, PLAYER_X, STAND_H, CHARACTERS } from './logic.js';
import { drawChaser, drawRunner, tigerVisualGap } from './characters.js';
import { skyColors, darkness, glow, sunHeight, clamp01 } from './daynight.js';

let NIGHT = 0; // current darkness (0..1), read by landscape pieces that light up at night

const TAU = Math.PI * 2;


function wrapX(offset, period) {
  return -(((offset % period) + period) % period);
}

const STARS = Array.from({ length: 70 }, (_, i) => {
  const r = (n) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
  return { x: r(1) * W, y: r(2) * (GROUND_Y - 190), s: 0.6 + r(3) * 1.4, ph: r(4) * 6.28 };
});

function drawSky(c, t, phase) {
  const sc = skyColors(phase);
  const g = c.createLinearGradient(0, 0, 0, GROUND_Y);
  g.addColorStop(0, sc.top);
  g.addColorStop(0.55, sc.mid);
  g.addColorStop(1, sc.bot);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);

  const night = NIGHT;
  const h = sunHeight(phase);
  const gl = glow(phase);

  // stars
  if (night > 0.05) {
    c.fillStyle = '#fff';
    for (const st of STARS) {
      c.globalAlpha = night * (0.5 + 0.5 * Math.sin(t * 2 + st.ph));
      c.fillRect(st.x, st.y, st.s, st.s);
    }
    c.globalAlpha = 1;
  }

  // sun: rises and sets along a vertical arc, turning orange near the horizon
  const sunY = 120 + (1 - h) * 230;
  if (sunY < GROUND_Y - 40) {
    const warm = clamp01(gl * 1.2);
    c.fillStyle = `rgba(255,${Math.round(235 - 110 * warm)},${Math.round(170 - 110 * warm)},0.3)`;
    c.beginPath(); c.arc(720, sunY, 120, 0, TAU); c.fill();
    c.fillStyle = `rgb(255,${Math.round(244 - 80 * warm)},${Math.round(190 - 100 * warm)})`;
    c.beginPath(); c.arc(720, sunY, 62, 0, TAU); c.fill();
  }
  // moon: opposite arc, with soft glow and craters
  const moonY = 120 + (1 + h) * 230;
  if (moonY < GROUND_Y - 40) {
    c.fillStyle = 'rgba(200,220,255,0.18)';
    c.beginPath(); c.arc(250, moonY, 78, 0, TAU); c.fill();
    c.fillStyle = '#f1f0e0';
    c.beginPath(); c.arc(250, moonY, 40, 0, TAU); c.fill();
    c.fillStyle = 'rgba(160,160,140,0.35)';
    for (const [dx, dy, r] of [[-12, -8, 8], [10, 6, 10], [-4, 16, 5]]) { c.beginPath(); c.arc(250 + dx, moonY + dy, r, 0, TAU); c.fill(); }
  }

  // birds by day, fading out as night falls
  const birdA = 1 - night;
  if (birdA > 0.02) {
    c.strokeStyle = '#3d2410';
    c.globalAlpha = birdA;
    c.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const bx = ((i * 260 + t * 22) % (W + 100)) - 50;
      const by = 70 + i * 28 + Math.sin(t * 2 + i) * 6;
      const f = Math.sin(t * 9 + i) * 5;
      c.beginPath();
      c.moveTo(bx - 10, by + f);
      c.quadraticCurveTo(bx - 4, by - 5, bx, by);
      c.quadraticCurveTo(bx + 4, by - 5, bx + 10, by + f);
      c.stroke();
    }
    c.globalAlpha = 1;
  }
}

function drawHills(c, dist) {
  c.fillStyle = '#c78a4d';
  const off = wrapX(dist * 0.05, 480);
  for (let x = off - 480; x < W + 480; x += 480) {
    c.beginPath();
    c.moveTo(x, GROUND_Y - 60);
    c.quadraticCurveTo(x + 120, GROUND_Y - 200, x + 240, GROUND_Y - 90);
    c.quadraticCurveTo(x + 360, GROUND_Y - 170, x + 480, GROUND_Y - 60);
    c.closePath();
    c.fill();
  }
}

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
    c.fillStyle = NIGHT > 0.15 ? `rgba(255,205,100,${0.35 + 0.65 * NIGHT})` : '#5a1f10';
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

function drawTemples(c, dist) {
  const period = 900;
  const off = wrapX(dist * 0.15, period);
  for (let x = off - period; x < W + period; x += period) {
    drawGopuram(c, x + 300, GROUND_Y - 36, 1.15);
    drawGopuram(c, x + 780, GROUND_Y - 36, 0.7);
  }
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

function drawPalms(c, dist, t) {
  const period = 330;
  const off = wrapX(dist * 0.4, period);
  for (let x = off - period, i = 0; x < W + period; x += period, i++) {
    const h = 170 + ((i * 37) % 5) * 14;
    drawPalm(c, x + 110, GROUND_Y - 22, h, Math.sin(t * 1.5 + i) * 3);
  }
}

function drawPaddy(c, dist) {
  // paddy field band behind the road
  c.fillStyle = '#7bb342';
  c.fillRect(0, GROUND_Y - 30, W, 40);
  c.fillStyle = '#9ccc65';
  const period = 60;
  const off = wrapX(dist * 0.7, period);
  for (let x = off; x < W + period; x += period) {
    c.fillRect(x, GROUND_Y - 30, 28, 40);
  }
  c.fillStyle = '#558b2f';
  for (let x = off + 10; x < W + period; x += period) {
    c.beginPath();
    c.moveTo(x, GROUND_Y - 22);
    c.lineTo(x + 3, GROUND_Y - 38);
    c.lineTo(x + 6, GROUND_Y - 22);
    c.fill();
  }
}

function drawRoad(c, dist) {
  c.fillStyle = '#c1844a';
  c.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  c.fillStyle = '#a86d3a';
  c.fillRect(0, GROUND_Y, W, 8);
  // dust specks
  c.fillStyle = '#9a6234';
  const off = wrapX(dist, 140);
  for (let x = off; x < W + 140; x += 140) {
    c.fillRect(x, GROUND_Y + 34, 46, 5);
    c.fillRect(x + 70, GROUND_Y + 62, 30, 4);
  }
  // kolam-style border at the bottom
  const period = 48;
  const o2 = wrapX(dist, period);
  c.fillStyle = '#fff8e1';
  c.fillRect(0, H - 30, W, 30);
  c.fillStyle = '#d32f2f';
  c.fillRect(0, H - 30, W, 4);
  for (let x = o2; x < W + period; x += period) {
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

// ---------- obstacles ----------

function drawRock(c, e) {
  const x = e.x;
  const y = GROUND_Y - e.h;
  c.fillStyle = '#757575';
  c.beginPath();
  c.moveTo(x, GROUND_Y);
  c.quadraticCurveTo(x + 2, y + 6, x + 16, y + 4);
  c.quadraticCurveTo(x + 30, y - 4, x + 42, y + 8);
  c.quadraticCurveTo(x + e.w + 2, y + 14, x + e.w, GROUND_Y);
  c.closePath();
  c.fill();
  c.fillStyle = '#9e9e9e';
  c.beginPath();
  c.ellipse(x + 20, y + 14, 12, 6, -0.3, 0, TAU);
  c.fill();
}

function drawPot(c, e) {
  // stacked clay "kudam"
  const cx = e.x + e.w / 2;
  const pot = (px, py, r) => {
    c.fillStyle = '#c4572d';
    c.beginPath();
    c.ellipse(px, py, r, r * 1.05, 0, 0, TAU);
    c.fill();
    c.fillStyle = '#a2431f';
    c.fillRect(px - r * 0.55, py - r * 1.25, r * 1.1, r * 0.3);
    c.strokeStyle = '#f5d9a8';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(px, py, r * 0.62, 0.2, Math.PI - 0.2);
    c.stroke();
  };
  pot(cx, GROUND_Y - 20, 20);
  pot(cx, GROUND_Y - 20 - 34, 15);
}

function drawCart(c, e, dist) {
  const x = e.x;
  const baseY = GROUND_Y - 30;
  // hay load
  c.fillStyle = '#e0b84c';
  c.beginPath();
  c.moveTo(x + 14, baseY - 6);
  c.quadraticCurveTo(x + 40, baseY - 56, x + 80, baseY - 44);
  c.quadraticCurveTo(x + 120, baseY - 50, x + e.w - 6, baseY - 6);
  c.closePath();
  c.fill();
  // bed
  c.fillStyle = '#6d4c2a';
  c.fillRect(x, baseY - 8, e.w - 8, 12);
  c.fillRect(x + e.w - 12, baseY - 4, 36, 5); // pole
  // wheel
  const cx = x + 60;
  const cy = GROUND_Y - 26;
  c.save();
  c.translate(cx, cy);
  c.rotate(-dist / 26);
  c.strokeStyle = '#3e2713';
  c.lineWidth = 6;
  c.beginPath();
  c.arc(0, 0, 26, 0, TAU);
  c.stroke();
  c.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(Math.cos((i * TAU) / 6) * 25, Math.sin((i * TAU) / 6) * 25);
    c.stroke();
  }
  c.restore();
}

function drawCow(c, e, t) {
  const x = e.x;
  const y = GROUND_Y;
  c.fillStyle = '#f2ebe0';
  // body
  c.beginPath();
  c.ellipse(x + 58, y - 38, 38, 22, 0, 0, TAU);
  c.fill();
  // hump
  c.beginPath();
  c.ellipse(x + 44, y - 58, 14, 10, 0, 0, TAU);
  c.fill();
  // neck+head (faces left, toward the runner)
  c.beginPath();
  c.ellipse(x + 20, y - 42, 14, 12, -0.5, 0, TAU);
  c.fill();
  c.fillStyle = '#d7c7b0';
  c.fillRect(x + 4, y - 38, 12, 8);
  c.fillStyle = '#222';
  c.beginPath();
  c.arc(x + 18, y - 48, 2, 0, TAU);
  c.fill();
  // horns
  c.strokeStyle = '#8d6e63';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(x + 22, y - 54);
  c.quadraticCurveTo(x + 24, y - 70, x + 14, y - 72);
  c.stroke();
  // legs
  c.strokeStyle = '#d7c7b0';
  c.lineWidth = 7;
  for (const lx of [34, 46, 68, 80]) {
    c.beginPath();
    c.moveTo(x + lx, y - 24);
    c.lineTo(x + lx, y - 2);
    c.stroke();
  }
  // tail
  c.strokeStyle = '#d7c7b0';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(x + 94, y - 46);
  c.quadraticCurveTo(x + 104 + Math.sin(t * 5) * 4, y - 32, x + 98, y - 14);
  c.stroke();
  // garland / bell
  c.fillStyle = '#f9a825';
  c.beginPath();
  c.arc(x + 10, y - 28, 4, 0, TAU);
  c.fill();
  c.fillStyle = '#c62828';
  c.fillRect(x + 28, y - 50, 8, 18);
}

function drawFrond(c, e, t) {
  // hanging mango-leaf & marigold "thoranam" garland strung across the road
  const x = e.x;
  const top = GROUND_Y - e.y - e.h;
  c.strokeStyle = '#5d4037';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(x + 6, 0);
  c.lineTo(x + 6, top + 8);
  c.moveTo(x + e.w - 6, 0);
  c.lineTo(x + e.w - 6, top + 8);
  c.stroke();
  c.beginPath();
  c.moveTo(x, top + 8);
  c.quadraticCurveTo(x + e.w / 2, top + 20, x + e.w, top + 8);
  c.stroke();
  const n = 6;
  for (let i = 0; i < n; i++) {
    const px = x + 10 + (i * (e.w - 20)) / (n - 1);
    const sw = Math.sin(t * 3 + i) * 2;
    c.fillStyle = '#2e7d32';
    c.beginPath();
    c.moveTo(px - 7, top + 12);
    c.quadraticCurveTo(px + sw, top + e.h + 6, px + 7, top + 12);
    c.closePath();
    c.fill();
    c.fillStyle = i % 2 ? '#ff9800' : '#ffc107';
    c.beginPath();
    c.arc(px + sw * 0.5, top + e.h - 6, 6, 0, TAU);
    c.fill();
  }
}

// ---------- pickups ----------

function drawCoconut(c) {
  const g = c.createRadialGradient(-6, -6, 2, 0, 0, 19);
  g.addColorStop(0, '#c5e86c');
  g.addColorStop(1, '#4c8c1f');
  c.fillStyle = g;
  c.strokeStyle = '#234411';
  c.lineWidth = 2.5;
  c.beginPath(); // tender coconut (ilaneer)
  c.moveTo(0, -14);
  c.bezierCurveTo(14, -15, 19, -2, 15, 8);
  c.bezierCurveTo(10, 19, -10, 19, -15, 8);
  c.bezierCurveTo(-19, -2, -14, -15, 0, -14);
  c.fill(); c.stroke();
  c.strokeStyle = 'rgba(35,68,17,0.55)';
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(0, -12); c.quadraticCurveTo(-9, 2, -3, 15);
  c.moveTo(0, -12); c.quadraticCurveTo(10, 2, 5, 15);
  c.stroke();
  c.fillStyle = '#e8d38a';
  c.strokeStyle = '#6d4c14';
  c.beginPath();
  c.moveTo(-8, -13); c.lineTo(-3, -19); c.lineTo(0, -15); c.lineTo(3, -19); c.lineTo(8, -13); c.quadraticCurveTo(0, -9, -8, -13);
  c.fill(); c.stroke();
}

function drawBananas(c) {
  for (const [rot, col] of [[0.45, '#e9a800'], [0.05, '#ffc61a'], [-0.38, '#ffdb3d']]) {
    c.save();
    c.translate(-9, -11);
    c.rotate(rot);
    c.fillStyle = col;
    c.strokeStyle = '#6b4a00';
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(3, 24, 26, 20);
    c.quadraticCurveTo(13, 14, 8, -1);
    c.closePath();
    c.fill(); c.stroke();
    c.restore();
  }
  c.fillStyle = '#5d4a12';
  c.fillRect(-14, -16, 8, 7);
}

function drawJasmine(c, t) {
  c.strokeStyle = '#3f7d2a';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(0, 2); c.quadraticCurveTo(-4, 14, -14, 17);
  c.stroke();
  c.fillStyle = '#6aa83f';
  c.beginPath();
  c.ellipse(-11, 11, 7, 3.5, -0.5, 0, TAU);
  c.fill();
  c.save();
  c.rotate(Math.sin(t * 2) * 0.25);
  c.fillStyle = '#fffdf6';
  c.strokeStyle = '#8c7a4a';
  c.lineWidth = 1.6;
  for (let i = 0; i < 6; i++) {
    c.save();
    c.rotate((i * TAU) / 6);
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(11, -8, 17, 0);
    c.quadraticCurveTo(11, 8, 0, 0);
    c.fill(); c.stroke();
    c.restore();
  }
  c.fillStyle = '#f9b417';
  c.beginPath();
  c.arc(0, 0, 4.5, 0, TAU);
  c.fill();
  c.restore();
}

function drawPickup(c, e, t) {
  const bob = Math.sin(t * 6 + e.x * 0.02) * 3;
  c.save();
  c.translate(e.x + e.w / 2, GROUND_Y - e.y - e.h / 2 + bob);
  const halo = c.createRadialGradient(0, 0, 4, 0, 0, 30);
  halo.addColorStop(0, 'rgba(255,240,150,0.75)');
  halo.addColorStop(1, 'rgba(255,240,150,0)');
  c.fillStyle = halo;
  c.fillRect(-30, -30, 60, 60);
  if (e.type === 'coconut') drawCoconut(c);
  else if (e.type === 'banana') drawBananas(c);
  else drawJasmine(c, t);
  c.restore();
}

let layerCanvas = null;
let layerCtx = null;
function getLayer() {
  if (!layerCanvas) {
    layerCanvas = document.createElement('canvas');
    layerCanvas.width = W;
    layerCanvas.height = H;
    layerCtx = layerCanvas.getContext('2d');
  }
  return layerCtx;
}

/** Draws one frame. `fx` carries visual-only data: shake, day/night phase, effects and frame time. */
export function draw(c, state, t, fx = {}) {
  const dist = state.distance;
  c.save();
  if (fx.shake > 0) {
    c.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
  }
  const phase = fx.phase ?? 0;
  NIGHT = darkness(phase);
  drawSky(c, t, phase);

  // landscape goes on its own transparent layer so only it (not the sky, sun or moon) gets tinted
  const L = getLayer();
  L.clearRect(0, 0, W, H);
  drawHills(L, dist);
  drawTemples(L, dist);
  drawPalms(L, dist, t);
  drawPaddy(L, dist);
  drawRoad(L, dist);
  L.globalCompositeOperation = 'source-atop';
  const warm = glow(phase) * (1 - NIGHT * 0.6);
  if (NIGHT > 0.01) { L.fillStyle = `rgba(14,24,84,${0.62 * NIGHT})`; L.fillRect(0, 0, W, H); }
  if (warm > 0.01) { L.fillStyle = `rgba(255,100,40,${0.2 * warm})`; L.fillRect(0, 0, W, H); }
  L.globalCompositeOperation = 'source-over';
  c.drawImage(layerCanvas, 0, 0);

  // obstacles & pickups
  for (const e of state.entities) {
    if (e.kind === 'pickup') {
      drawPickup(c, e, t);
      continue;
    }
    c.globalAlpha = e.hit ? 0.5 : 1;
    if (e.type === 'rock') drawRock(c, e);
    else if (e.type === 'pot') drawPot(c, e);
    else if (e.type === 'cart') drawCart(c, e, dist);
    else if (e.type === 'cow') drawCow(c, e, t);
    else drawFrond(c, e, t);
    c.globalAlpha = 1;
  }

  const ch = CHARACTERS[state.character] ?? CHARACTERS.man;

  // shadow of the runner
  c.fillStyle = 'rgba(0,0,0,0.2)';
  c.beginPath();
  c.ellipse(PLAYER_X, GROUND_Y + 3, ((ch.hit.w * 0.55) - state.player.y * 0.05), 5, 0, 0, TAU);
  c.fill();

  drawChaser(c, state, t, ch.chaser);
  drawRunner(c, state, t, ch.runner);
  fx.effects?.draw(c, fx.dt ?? 0);

  // danger vignette
  const danger = Math.max(0, Math.min(1, (180 - state.gap) / 130));
  if (danger > 0) {
    const g = c.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
    g.addColorStop(0, 'rgba(180,0,0,0)');
    g.addColorStop(1, `rgba(180,0,0,${0.45 * danger})`);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }
  c.restore();
}

export { STAND_H };
