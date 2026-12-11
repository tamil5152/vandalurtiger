// Canvas renderer: everything is drawn procedurally, so there are no image assets to load.
import { W, H, GROUND_Y, PLAYER_X, CATCH_GAP, STAND_H } from './logic.js';
import { skyColors, darkness, glow, sunHeight, clamp01 } from './daynight.js';

let NIGHT = 0; // current darkness (0..1), read by landscape pieces that light up at night

const TAU = Math.PI * 2;

/** Map the logical tiger gap to how far (px) the tiger's head is drawn from the man. */
export function tigerVisualGap(gap) {
  return 40 + (gap - CATCH_GAP) * 0.5;
}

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

function drawPickup(c, e, t) {
  const bob = Math.sin(t * 6 + e.x * 0.02) * 3;
  const cx = e.x + e.w / 2;
  const cy = GROUND_Y - e.y - e.h / 2 + bob;
  if (e.type === 'coconut') {
    c.fillStyle = '#7cb342';
    c.beginPath();
    c.arc(cx, cy, 16, 0, TAU);
    c.fill();
    c.fillStyle = '#aed581';
    c.beginPath();
    c.arc(cx - 5, cy - 6, 5, 0, TAU);
    c.fill();
    c.fillStyle = '#e8d9a0';
    c.beginPath();
    c.arc(cx, cy - 14, 5, 0, TAU);
    c.fill();
  } else if (e.type === 'banana') {
    c.strokeStyle = '#fdd835';
    c.lineWidth = 9;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(cx, cy - 6, 15, 0.3, Math.PI - 0.3);
    c.stroke();
    c.strokeStyle = '#6d5b1a';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(cx, cy - 6, 15, 0.3, 0.45);
    c.stroke();
  } else {
    // jasmine (malli) flower
    c.fillStyle = '#ffffff';
    c.strokeStyle = '#cdb98a';
    c.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6 + t;
      c.beginPath();
      c.ellipse(cx + Math.cos(a) * 8, cy + Math.sin(a) * 8, 6, 3.5, a, 0, TAU);
      c.fill();
      c.stroke();
    }
    c.fillStyle = '#fbc02d';
    c.beginPath();
    c.arc(cx, cy, 3.5, 0, TAU);
    c.fill();
  }
}

// ---------- characters ----------
// Characters are built from articulated, shaded parts (2-bone legs/arms solved with IK)
// to look much closer to real anatomy than flat cartoon shapes.

/** Tapered limb segment between two circles. */
function taper(c, x1, y1, r1, x2, y2, r2, fill) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const nx = Math.cos(a + Math.PI / 2), ny = Math.sin(a + Math.PI / 2);
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(x1 + nx * r1, y1 + ny * r1);
  c.lineTo(x2 + nx * r2, y2 + ny * r2);
  c.arc(x2, y2, r2, a + Math.PI / 2, a - Math.PI / 2, true);
  c.lineTo(x1 - nx * r1, y1 - ny * r1);
  c.arc(x1, y1, r1, a - Math.PI / 2, a + Math.PI / 2, true);
  c.closePath();
  c.fill();
}

/** Two-bone IK: returns the joint (knee/elbow) for a chain hip -> foot. dir = +1/-1 bend side. */
function ik2(hx, hy, fx, fy, l1, l2, dir) {
  let dx = fx - hx, dy = fy - hy;
  let d = Math.hypot(dx, dy);
  const max = l1 + l2 - 0.01;
  if (d > max) { dx *= max / d; dy *= max / d; d = max; }
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const mx = hx + (dx * a) / d, my = hy + (dy * a) / d;
  return { kx: mx + (-dy / d) * h * dir, ky: my + (dx / d) * h * dir, fx: hx + dx, fy: hy + dy };
}

function manLeg(c, hipX, hipY, phase, air, far, state) {
  const stride = 26, lift = 24;
  let fx, fy;
  if (air) {
    fx = hipX + (far ? -22 : 24);
    fy = hipY + (far ? 52 : 34) - 58 + 0; // tucked legs while jumping
    fy = -(far ? 8 : 26);
  } else {
    fx = hipX - stride * Math.cos(phase);
    fy = -lift * Math.max(0, Math.sin(phase));
  }
  const j = ik2(hipX, hipY, fx, fy, 31, 31, 1);
  const skin = far ? '#6e4328' : '#8b5a38';
  const dark = far ? '#563219' : '#6e4327';
  taper(c, hipX, hipY, 8.5, j.kx, j.ky, 6.5, skin); // thigh
  taper(c, j.kx, j.ky, 6, j.fx, j.fy - 4, 4, skin); // calf
  // calf shading
  c.strokeStyle = dark; c.lineWidth = 1.5; c.globalAlpha = 0.5;
  c.beginPath(); c.moveTo(j.kx - 2, j.ky + 4); c.lineTo(j.fx - 2, j.fy - 10); c.stroke(); c.globalAlpha = 1;
  // bare foot
  c.fillStyle = dark;
  c.beginPath();
  c.ellipse(j.fx + 5, j.fy - 2, 9, 3.5, -0.08, 0, TAU);
  c.fill();
  return j;
}

function manArm(c, shX, shY, phase, far) {
  const sw = Math.sin(phase + (far ? 0 : Math.PI));
  const hx = shX + sw * 22 + 6, hy = shY + 40 - Math.abs(sw) * 4 - 8;
  const j = ik2(shX, shY, hx, hy, 24, 22, -1);
  const skin = far ? '#6e4328' : '#8b5a38';
  taper(c, shX, shY, 6, j.kx, j.ky, 5, skin);
  taper(c, j.kx, j.ky, 4.8, j.fx, j.fy, 3.4, skin);
  c.fillStyle = skin;
  c.beginPath(); c.arc(j.fx, j.fy, 4.2, 0, TAU); c.fill();
  return j;
}

function drawMan(c, state, t) {
  const p = state.player;
  const feetY = GROUND_Y - p.y;
  const phase = (state.distance / 30) % TAU;
  const air = !p.onGround;
  const blink = state.invuln > 0 && Math.floor(t * 14) % 2 === 0;
  if (blink) c.globalAlpha = 0.45;
  c.save();
  c.translate(PLAYER_X, feetY);
  if (p.sliding) c.rotate(-1.2);
  else c.rotate(air ? -0.08 : -0.1); // running lean
  if (state.stumble > 0) c.rotate(Math.sin(t * 40) * 0.07);

  const hipX = -2, hipY = -60, shY = -100;

  // far limbs
  manArm(c, 0, shY + 2, phase, true);
  manLeg(c, hipX, hipY, phase + Math.PI, air, true, state);

  // torso: broad shoulders tapering to waist, cotton shirt with check pattern
  const shirt = c.createLinearGradient(-14, shY, 14, hipY);
  shirt.addColorStop(0, '#2e6fb7');
  shirt.addColorStop(1, '#1f4f8a');
  c.fillStyle = shirt;
  c.beginPath();
  c.moveTo(-12, shY + 2);
  c.quadraticCurveTo(0, shY - 5, 13, shY + 2);
  c.quadraticCurveTo(16, shY + 18, 12, hipY + 2);
  c.lineTo(-11, hipY + 2);
  c.quadraticCurveTo(-15, shY + 20, -12, shY + 2);
  c.fill();
  c.save();
  c.clip();
  c.strokeStyle = 'rgba(255,255,255,0.22)';
  c.lineWidth = 1.2;
  for (let i = -16; i < 18; i += 6) { c.beginPath(); c.moveTo(i, shY - 6); c.lineTo(i + 2, hipY + 4); c.stroke(); }
  for (let j = shY; j < hipY + 4; j += 6) { c.beginPath(); c.moveTo(-16, j); c.lineTo(18, j); c.stroke(); }
  c.fillStyle = 'rgba(0,0,0,0.16)'; // back-side shadow
  c.fillRect(-16, shY - 6, 8, 60);
  c.restore();
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1;
  c.beginPath(); c.moveTo(6, shY + 4); c.lineTo(5, hipY); c.stroke(); // placket
  // short sleeve
  taper(c, 0, shY + 2, 7.5, 1 + Math.sin(phase) * 3, shY + 14, 7, '#2a63a8');

  // veshti (white dhoti) tucked up to the knee, with golden border and folds
  const flutter = Math.sin(phase * 2) * 3;
  const vg = c.createLinearGradient(-16, hipY, 18, hipY + 40);
  vg.addColorStop(0, '#ffffff');
  vg.addColorStop(1, '#d9d4c4');
  c.fillStyle = vg;
  c.beginPath();
  c.moveTo(-13, hipY - 5);
  c.lineTo(14, hipY - 5);
  c.quadraticCurveTo(20 + flutter, hipY + 18, 16 + flutter, hipY + 30);
  c.lineTo(-18 - flutter * 1.5, hipY + 33);
  c.quadraticCurveTo(-16, hipY + 14, -13, hipY - 5);
  c.fill();
  c.strokeStyle = 'rgba(120,110,90,0.45)'; c.lineWidth = 1;
  for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-8 + i * 6, hipY); c.quadraticCurveTo(-8 + i * 7 + flutter, hipY + 16, -10 + i * 7 + flutter, hipY + 31); c.stroke(); }
  c.fillStyle = '#d4a017'; // zari border
  c.beginPath();
  c.moveTo(-18 - flutter * 1.5, hipY + 30); c.lineTo(16 + flutter, hipY + 27);
  c.lineTo(16 + flutter, hipY + 30); c.lineTo(-18 - flutter * 1.5, hipY + 33);
  c.fill();
  c.fillStyle = '#6d3b14'; // waist belt
  c.fillRect(-13, hipY - 6, 27, 4);

  // near leg + arm
  manLeg(c, hipX, hipY, phase, air, false, state);
  manArm(c, 0, shY + 2, phase, false);

  // angavastram (towel) over shoulder, streaming back in the wind
  c.fillStyle = '#c62828';
  c.beginPath();
  c.moveTo(-6, shY - 1);
  c.lineTo(8, shY + 6);
  c.quadraticCurveTo(-16, shY + 8 + Math.sin(t * 14) * 5, -44, shY + 2 + Math.sin(t * 11) * 8);
  c.quadraticCurveTo(-18, shY - 8, -6, shY - 1);
  c.fill();
  c.strokeStyle = '#ffd54f'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(-10, shY + 3); c.quadraticCurveTo(-26, shY + 4 + Math.sin(t * 14) * 4, -42, shY + 3 + Math.sin(t * 11) * 7); c.stroke();

  // neck + head
  c.fillStyle = '#80502f';
  c.fillRect(-3, shY - 9, 9, 11);
  const hx = 3, hy = shY - 19;
  const fg = c.createRadialGradient(hx + 3, hy - 3, 2, hx, hy, 13);
  fg.addColorStop(0, '#a56b43'); fg.addColorStop(1, '#7c4b2b');
  c.fillStyle = fg;
  c.beginPath(); c.ellipse(hx, hy, 9.5, 12, 0.05, 0, TAU); c.fill();
  c.beginPath(); c.ellipse(hx + 9, hy + 2, 2.6, 4, 0, 0, TAU); c.fill(); // nose
  c.fillStyle = '#6e4327';
  c.beginPath(); c.ellipse(hx - 7, hy + 1, 2.6, 4, 0, 0, TAU); c.fill(); // ear
  // hair
  c.fillStyle = '#16100c';
  c.beginPath();
  c.moveTo(hx - 10, hy + 1);
  c.quadraticCurveTo(hx - 12, hy - 15, hx + 2, hy - 14);
  c.quadraticCurveTo(hx + 11, hy - 14, hx + 10, hy - 6);
  c.quadraticCurveTo(hx + 3, hy - 9, hx - 4, hy - 4);
  c.quadraticCurveTo(hx - 7, hy - 2, hx - 10, hy + 1);
  c.fill();
  // eye, brow, moustache, mouth
  const scared = state.gap < 170;
  c.fillStyle = '#f4efe6';
  c.beginPath(); c.ellipse(hx + 5, hy - 1, scared ? 3 : 2.4, scared ? 2.8 : 1.8, 0, 0, TAU); c.fill();
  c.fillStyle = '#1b1008';
  c.beginPath(); c.arc(hx + 6, hy - 1, 1.3, 0, TAU); c.fill();
  c.strokeStyle = '#14100c'; c.lineWidth = 1.8;
  c.beginPath(); c.moveTo(hx + 1.5, hy - (scared ? 7 : 5)); c.lineTo(hx + 8, hy - (scared ? 5 : 5.6)); c.stroke();
  c.fillStyle = '#14100c';
  c.beginPath(); c.moveTo(hx + 1, hy + 6); c.quadraticCurveTo(hx + 6, hy + 3.5, hx + 11, hy + 5.5); c.quadraticCurveTo(hx + 6, hy + 8, hx + 1, hy + 6); c.fill();
  if (scared) { c.fillStyle = '#3d1410'; c.beginPath(); c.ellipse(hx + 6, hy + 9.5, 2.2, 2.8, 0, 0, TAU); c.fill(); }
  else { c.strokeStyle = '#4a2a18'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(hx + 3, hy + 9); c.lineTo(hx + 8, hy + 9); c.stroke(); }
  // sweat drop when the tiger is close
  if (scared) { c.fillStyle = 'rgba(170,220,255,0.85)'; c.beginPath(); c.ellipse(hx - 9, hy - 6 + ((t * 30) % 8), 1.6, 2.6, 0, 0, TAU); c.fill(); }
  // sacred ash / vibhuti on the forehead
  c.strokeStyle = '#f2efe6'; c.lineWidth = 1.2;
  for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(hx + 1, hy - 9 + i * 1.6); c.lineTo(hx + 7, hy - 8.5 + i * 1.6); c.stroke(); }
  c.restore();
  c.globalAlpha = 1;
}

function tigerLeg(c, sx, sy, phase, front, far, gnd) {
  const stride = front ? 34 : 30, lift = 30;
  const fx = sx - stride * Math.cos(phase);
  const fy = gnd - lift * Math.max(0, Math.sin(phase));
  const l1 = front ? 40 : 46, l2 = front ? 38 : 44;
  // front elbows bend backwards, hind knees bend forwards
  const j = ik2(sx, sy, fx, fy - 8, l1, l2, front ? -1 : 1);
  const base = far ? '#c2610e' : '#ee7f14';
  const dark = far ? '#8a4306' : '#b35208';
  const upperR = front ? 13 : 17;
  taper(c, sx, sy, upperR, j.kx, j.ky, 9.5, base);
  taper(c, j.kx, j.ky, 9, j.fx, j.fy + 2, 7, base);
  taper(c, j.kx + (j.fx - j.kx) * 0.55, j.ky + (j.fy - j.ky) * 0.55, 7.5, j.fx, j.fy + 2, 7, far ? '#d6d0bf' : '#f4e6cc');
  // dark stripe bars on the limb
  c.strokeStyle = '#17110c'; c.lineWidth = 3; c.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const t = 0.25 + i * 0.4;
    const px = sx + (j.kx - sx) * t, py = sy + (j.ky - sy) * t;
    c.beginPath(); c.moveTo(px - 6, py - 3); c.lineTo(px + 6, py + 5); c.stroke();
  }
  // paw
  c.fillStyle = far ? '#d6d0bf' : '#f4e6cc';
  c.beginPath(); c.ellipse(j.fx + 6, j.fy + 4, 13, 6.5, 0, 0, TAU); c.fill();
  c.strokeStyle = dark; c.lineWidth = 1;
  for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(j.fx + 8 + i * 4, j.fy + 2); c.lineTo(j.fx + 8 + i * 4, j.fy + 8); c.stroke(); }
}

function drawTiger(c, state, t) {
  const headX = PLAYER_X - tigerVisualGap(state.gap);
  const phase = (state.distance / 26 + t * 1.5) % TAU;
  const gnd = GROUND_Y;
  const by = gnd - 78 + Math.sin(phase * 2) * 4; // body centre line
  const spineTilt = Math.sin(phase) * 3;
  c.save();
  c.translate(headX, 0);

  // ground shadow
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.beginPath(); c.ellipse(-92, gnd + 4, 105, 9, 0, 0, TAU); c.fill();

  const shoulder = { x: -44, y: by + 8 };
  const hip = { x: -140, y: by + 6 };

  // tail (behind everything)
  c.save();
  const wag = Math.sin(t * 6) * 8;
  c.lineCap = 'round';
  c.strokeStyle = '#d9700f'; c.lineWidth = 12;
  c.beginPath(); c.moveTo(-164, by - 8); c.bezierCurveTo(-200, by - 6, -210, by - 50 + wag, -196, by - 74 + wag); c.stroke();
  c.strokeStyle = '#17110c'; c.lineWidth = 12;
  c.beginPath(); c.moveTo(-203, by - 56 + wag * 0.9); c.lineTo(-196, by - 74 + wag); c.stroke();
  c.lineWidth = 12; c.setLineDash([5, 14]);
  c.beginPath(); c.moveTo(-164, by - 8); c.bezierCurveTo(-200, by - 6, -210, by - 50 + wag, -196, by - 74 + wag); c.stroke();
  c.setLineDash([]);
  c.restore();

  // far legs
  tigerLeg(c, hip.x + 4, hip.y + 10, phase + 0.9 + Math.PI, false, true, gnd);
  tigerLeg(c, shoulder.x + 6, shoulder.y + 12, phase + Math.PI, true, true, gnd);

  // torso path
  const body = () => {
    c.beginPath();
    c.moveTo(-26, by - 40 + spineTilt);
    c.bezierCurveTo(-60, by - 44, -100, by - 40, -134, by - 36);
    c.bezierCurveTo(-158, by - 34, -176, by - 14, -170, by + 12);
    c.bezierCurveTo(-166, by + 34, -146, by + 40, -128, by + 30);
    c.bezierCurveTo(-104, by + 24, -74, by + 30, -48, by + 34);
    c.bezierCurveTo(-26, by + 36, -8, by + 18, -8, by - 4);
    c.bezierCurveTo(-8, by - 24, -14, by - 36, -26, by - 40 + spineTilt);
    c.closePath();
  };
  const bg = c.createLinearGradient(0, by - 44, 0, by + 38);
  bg.addColorStop(0, '#b5530a');
  bg.addColorStop(0.35, '#ee7d12');
  bg.addColorStop(0.7, '#f39a2c');
  bg.addColorStop(0.82, '#f6dcb4');
  bg.addColorStop(1, '#fbf0dc');
  body();
  c.fillStyle = bg; c.fill();
  c.save();
  body(); c.clip();
  // muscle shading: shoulder & haunch
  const sh = c.createRadialGradient(-52, by - 6, 4, -52, by - 6, 44);
  sh.addColorStop(0, 'rgba(255,190,90,0.45)'); sh.addColorStop(1, 'rgba(255,190,90,0)');
  c.fillStyle = sh; c.fillRect(-120, by - 60, 140, 110);
  const hs = c.createRadialGradient(-146, by - 2, 6, -146, by - 2, 50);
  hs.addColorStop(0, 'rgba(255,190,90,0.4)'); hs.addColorStop(1, 'rgba(120,50,0,0.25)');
  c.fillStyle = hs; c.fillRect(-200, by - 60, 120, 120);
  // stripes: tapered, slightly curved, longest on the flank
  c.fillStyle = '#17110c';
  const stripes = [-36, -48, -60, -72, -84, -96, -108, -120, -132, -146, -158];
  stripes.forEach((sx, i) => {
    const len = 30 + ((i * 7) % 5) * 5 + (i > 6 ? 4 : 0);
    const w = 5.5 - (i % 3) * 0.8;
    const lean = i > 7 ? -8 : 6;
    c.beginPath();
    c.moveTo(sx - w, by - 44);
    c.bezierCurveTo(sx - w + lean * 0.3, by - 44 + len * 0.45, sx + lean, by - 44 + len * 0.8, sx + lean * 1.2, by - 44 + len + 12);
    c.bezierCurveTo(sx + w + lean * 0.5, by - 44 + len * 0.7, sx + w + 1, by - 44 + len * 0.4, sx + w, by - 44);
    c.closePath(); c.fill();
    if (i % 2 === 0) { // secondary shorter stripe on the lower flank
      c.beginPath();
      c.moveTo(sx + 5, by - 6);
      c.quadraticCurveTo(sx + 8 + lean * 0.4, by + 4, sx + 3 + lean * 0.6, by + 18);
      c.quadraticCurveTo(sx + 1, by + 6, sx + 5 - 3, by - 6);
      c.fill();
    }
  });
  // belly underside shade
  const bs = c.createLinearGradient(0, by + 18, 0, by + 40);
  bs.addColorStop(0, 'rgba(0,0,0,0)'); bs.addColorStop(1, 'rgba(90,60,30,0.28)');
  c.fillStyle = bs; c.fillRect(-190, by + 18, 190, 30);
  // fur texture ticks along the back
  c.strokeStyle = 'rgba(255,170,70,0.5)'; c.lineWidth = 1;
  for (let x = -150; x < -20; x += 5) { c.beginPath(); c.moveTo(x, by - 42 + Math.sin(x) * 2); c.lineTo(x - 3, by - 36 + Math.sin(x) * 2); c.stroke(); }
  c.restore();

  // near legs
  tigerLeg(c, hip.x - 2, hip.y + 8, phase + 0.9, false, false, gnd);
  tigerLeg(c, shoulder.x + 2, shoulder.y + 10, phase, true, false, gnd);

  // ---- head ----
  const hy = by - 20 - Math.sin(phase) * 3;
  const open = Math.max(0, Math.min(1, (260 - state.gap) / 190));
  c.save();
  c.translate(-8, hy);
  c.rotate(-0.05 + Math.sin(phase) * 0.03);

  // neck ruff
  c.fillStyle = '#e8780f';
  c.beginPath(); c.ellipse(-22, 4, 30, 30, 0, 0, TAU); c.fill();
  c.fillStyle = '#f7e9d0';
  c.beginPath(); c.moveTo(-26, 28); c.quadraticCurveTo(-6, 40, 14, 26); c.quadraticCurveTo(-6, 30, -26, 28); c.fill();

  // lower jaw (drawn first so the upper jaw overlaps)
  const jawDrop = open * 22;
  c.fillStyle = '#7a1018';
  c.beginPath(); c.moveTo(4, 14); c.lineTo(46, 14 + jawDrop * 0.5); c.lineTo(44, 24 + jawDrop); c.lineTo(2, 28 + jawDrop * 0.4); c.closePath(); c.fill();
  c.fillStyle = '#d65a6b'; // tongue
  c.beginPath(); c.ellipse(26, 20 + jawDrop * 0.75, 15, 4 + open * 3, 0.05, 0, TAU); c.fill();
  c.fillStyle = '#f5efe0'; // lower fangs
  c.beginPath(); c.moveTo(38, 17 + jawDrop * 0.55); c.lineTo(41, 6 + jawDrop * 0.25); c.lineTo(44, 17 + jawDrop * 0.55); c.fill();
  c.fillStyle = '#f7ead2'; // chin
  c.beginPath(); c.ellipse(24, 26 + jawDrop, 24, 7, 0.08, 0, TAU); c.fill();

  // skull
  const hg = c.createLinearGradient(0, -34, 0, 22);
  hg.addColorStop(0, '#c9600c'); hg.addColorStop(0.5, '#f08414'); hg.addColorStop(1, '#f5c27a');
  c.fillStyle = hg;
  c.beginPath();
  c.moveTo(-28, -8);
  c.bezierCurveTo(-26, -34, 2, -40, 22, -28); // forehead
  c.bezierCurveTo(34, -22, 44, -10, 52, -4); // nose bridge
  c.bezierCurveTo(56, 0, 54, 8, 48, 12); // nose tip
  c.lineTo(8, 14); // upper lip line
  c.bezierCurveTo(-14, 24, -30, 18, -28, -8);
  c.fill();
  // muzzle
  c.fillStyle = '#f8ecd6';
  c.beginPath(); c.ellipse(34, 5, 21, 11, 0.1, 0, TAU); c.fill();
  // cheek ruff
  c.fillStyle = '#f2a04a';
  c.beginPath(); c.moveTo(-30, 4); c.lineTo(-44, 14); c.lineTo(-30, 14); c.lineTo(-36, 26); c.lineTo(-14, 22); c.closePath(); c.fill();
  // nose
  c.fillStyle = '#d9707a';
  c.beginPath(); c.moveTo(46, -5); c.quadraticCurveTo(56, -4, 54, 3); c.quadraticCurveTo(50, 7, 44, 2); c.closePath(); c.fill();
  c.fillStyle = '#2a1410'; c.beginPath(); c.ellipse(52, -1, 1.6, 1.2, 0, 0, TAU); c.fill();
  // upper fangs + teeth
  c.fillStyle = '#f8f2e2';
  c.beginPath(); c.moveTo(38, 11); c.lineTo(41, 11 + 7 + open * 8); c.lineTo(44, 11); c.fill();
  c.beginPath(); c.moveTo(24, 12); c.lineTo(26, 12 + 4 + open * 4); c.lineTo(29, 12); c.fill();
  // mouth line + whisker dots
  c.strokeStyle = '#2a1410'; c.lineWidth = 1.8;
  c.beginPath(); c.moveTo(8, 14); c.quadraticCurveTo(26, 12 + jawDrop * 0.2, 47, 11); c.stroke();
  c.fillStyle = '#2a1410';
  for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) { c.beginPath(); c.arc(30 + i * 5, 2 + k * 4, 0.9, 0, TAU); c.fill(); }
  c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 1;
  for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(34, 5 + i); c.quadraticCurveTo(16, 12 + i * 5 + Math.sin(t * 9) * 2, -2, 8 + i * 8); c.stroke(); }
  // forehead + cheek stripes
  c.fillStyle = '#17110c';
  for (let i = 0; i < 3; i++) {
    c.beginPath(); c.moveTo(-8 + i * 9, -34 + i * 2); c.lineTo(-6 + i * 9, -18 + i); c.lineTo(-4 + i * 9, -34 + i * 2); c.fill();
  }
  c.beginPath(); c.moveTo(-26, 0); c.quadraticCurveTo(-12, 2, -2, 10); c.lineTo(-3, 6); c.quadraticCurveTo(-14, -1, -26, -4); c.fill();
  c.beginPath(); c.moveTo(-28, 10); c.quadraticCurveTo(-14, 10, -6, 17); c.lineTo(-8, 12); c.quadraticCurveTo(-16, 6, -28, 6); c.fill();
  // ears: rounded, black rim with white spot
  for (const ex of [-18, 6]) {
    c.fillStyle = '#e8780f'; c.beginPath(); c.arc(ex, -33, 11, 0, TAU); c.fill();
    c.fillStyle = '#f7e9d0'; c.beginPath(); c.arc(ex + 1, -32, 6.5, 0, TAU); c.fill();
    c.strokeStyle = '#17110c'; c.lineWidth = 2.5; c.beginPath(); c.arc(ex, -33, 10.5, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
  }
  // eye: amber iris, round pupil, dark liner and angry brow
  c.fillStyle = '#17110c';
  c.beginPath(); c.ellipse(24, -10, 9.5, 5.5, 0.18, 0, TAU); c.fill();
  const ig = c.createRadialGradient(25, -11, 1, 25, -10, 6);
  ig.addColorStop(0, '#fff3a0'); ig.addColorStop(1, '#e0a010');
  c.fillStyle = ig; c.beginPath(); c.ellipse(25, -10, 6.5, 4.4, 0.18, 0, TAU); c.fill();
  c.fillStyle = '#0a0604'; c.beginPath(); c.ellipse(26, -10, 2.2, 4, 0.18, 0, TAU); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(23, -12, 1, 0, TAU); c.fill();
  c.fillStyle = '#17110c';
  c.beginPath(); c.moveTo(12, -22); c.lineTo(36, -12); c.lineTo(34, -17); c.lineTo(14, -26); c.fill();
  c.restore();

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

/** Draws one frame. `fx` carries visual-only data (shake). */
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

  // shadow of man
  c.fillStyle = 'rgba(0,0,0,0.2)';
  c.beginPath();
  c.ellipse(PLAYER_X, GROUND_Y + 3, 22 - state.player.y * 0.05, 5, 0, 0, TAU);
  c.fill();

  drawTiger(c, state, t);
  drawMan(c, state, t);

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
