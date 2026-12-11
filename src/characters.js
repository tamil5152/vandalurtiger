// Character artwork: man, lady, tiger and elephant. Everything is drawn procedurally.
// Limbs are articulated and solved with 2-bone IK so the gaits look natural.
import { GROUND_Y, PLAYER_X, CATCH_GAP, CHARACTERS } from './logic.js';

const TAU = Math.PI * 2;

/** Map the logical chaser gap to how far (px) its head is drawn from the runner. */
export function tigerVisualGap(gap) {
  return 40 + (gap - CATCH_GAP) * 0.5;
}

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

// ---------- humans (man & lady) ----------
// Natural running: legs and arms are solved with 2-bone IK, feet have a real flight phase
// (both feet off the ground), the body bobs, leans into the run and the arms counter-swing.

const HUMAN = {
  man: {
    hip: -60, sh: -100, l1: 31, l2: 31, thigh: 8.5, calf: 6.5, arm: [24, 22],
    skin: '#8b5a38', skinFar: '#6e4328', dark: '#6e4327', darkFar: '#563219', neck: '#80502f',
    face: ['#a56b43', '#7c4b2b'],
  },
  lady: {
    hip: -57, sh: -94, l1: 29.5, l2: 29.5, thigh: 7, calf: 5.2, arm: [22, 20],
    skin: '#aa7350', skinFar: '#8b5b3b', dark: '#845332', darkFar: '#6a4228', neck: '#9a6340',
    face: ['#c58a5d', '#9d6642'],
  },
};

const smoothstep01 = (x) => Math.max(0, Math.min(1, x));

function humanFoot(L, hipX, phase, air, far) {
  if (air) return far ? { x: hipX - 24, y: -6, swing: 0.2 } : { x: hipX + 22, y: -26, swing: 0.9 };
  const stride = 26, lift = 24;
  // planted while sin < -0.35, so both feet leave the ground briefly (running, not walking)
  const swing = smoothstep01((Math.sin(phase) + 0.35) / 1.35);
  return { x: hipX - stride * Math.cos(phase), y: -lift * Math.pow(swing, 0.85), swing };
}

function humanLeg(c, L, hipX, hipY, phase, air, far) {
  const f = humanFoot(L, hipX, phase, air, far);
  const j = ik2(hipX, hipY, f.x, f.y - 4, L.l1, L.l2, -1); // knee bends forward
  const skin = far ? L.skinFar : L.skin;
  const dark = far ? L.darkFar : L.dark;
  taper(c, hipX, hipY, L.thigh, j.kx, j.ky, L.calf, skin);
  taper(c, j.kx, j.ky, L.calf - 0.4, j.fx, j.fy, L.calf - 2.2, skin);
  c.strokeStyle = dark; c.lineWidth = 1.4; c.globalAlpha = 0.45; // calf muscle line
  c.beginPath(); c.moveTo(j.kx - 2, j.ky + 5); c.quadraticCurveTo(j.kx - 5, (j.ky + j.fy) / 2, j.fx - 2, j.fy - 8); c.stroke();
  c.globalAlpha = 1;
  // foot: toes dip during the swing and the heel strikes first
  c.save();
  c.translate(j.fx, j.fy + 2);
  c.rotate(f.swing * 0.55 - 0.1);
  c.fillStyle = dark;
  c.beginPath(); c.ellipse(5, 0, 9, 3.4, 0, 0, TAU); c.fill();
  c.restore();
  return j;
}

function humanArm(c, L, shX, shY, phase, far) {
  const sw = Math.sin(phase + (far ? 0 : Math.PI)); // arms counter-swing the legs
  const hx = shX + sw * 20 + 6;
  const hy = shY + L.arm[0] + L.arm[1] - 16 - Math.max(0, sw) * 12;
  const j = ik2(shX, shY, hx, hy, L.arm[0], L.arm[1], 1); // elbow bends backwards
  const skin = far ? L.skinFar : L.skin;
  taper(c, shX, shY, 5.6, j.kx, j.ky, 4.6, skin);
  taper(c, j.kx, j.ky, 4.4, j.fx, j.fy, 3.3, skin);
  c.fillStyle = skin;
  c.beginPath(); c.arc(j.fx, j.fy, 4, 0, TAU); c.fill(); // loose fist
  return j;
}

function drawHuman(c, state, t, kind) {
  const L = HUMAN[kind];
  const lady = kind === 'lady';
  const p = state.player;
  const feetY = GROUND_Y - p.y;
  const phase = (state.distance / 26) % TAU;
  const air = !p.onGround;
  const blink = state.invuln > 0 && Math.floor(t * 14) % 2 === 0;
  if (blink) c.globalAlpha = 0.45;
  const bob = air || p.sliding ? 0 : 3.2 * Math.cos(phase) * Math.cos(phase); // highest in the flight phase
  c.save();
  c.translate(PLAYER_X, feetY - bob);
  if (p.sliding) c.rotate(-1.2);
  else c.rotate(air ? -0.06 : -0.13); // lean forward into the run
  if (state.stumble > 0) c.rotate(Math.sin(t * 40) * 0.07);

  const hipX = -2, hipY = L.hip, shY = L.sh;
  const fl = Math.sin(phase * 2) * 3;

  // far limbs
  humanArm(c, L, 0, shY + 2, phase, true);
  const jFar = humanLeg(c, L, hipX, hipY, phase + Math.PI, air, true);

  // ---- torso ----
  if (!lady) {
    const shirt = c.createLinearGradient(-14, shY, 14, hipY);
    shirt.addColorStop(0, '#2e6fb7'); shirt.addColorStop(1, '#1f4f8a');
    c.fillStyle = shirt;
    c.beginPath();
    c.moveTo(-12, shY + 2);
    c.quadraticCurveTo(0, shY - 5, 13, shY + 2);
    c.quadraticCurveTo(16, shY + 18, 12, hipY + 2);
    c.lineTo(-11, hipY + 2);
    c.quadraticCurveTo(-15, shY + 20, -12, shY + 2);
    c.fill();
    c.save(); c.clip();
    c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 1.2;
    for (let i = -16; i < 18; i += 6) { c.beginPath(); c.moveTo(i, shY - 6); c.lineTo(i + 2, hipY + 4); c.stroke(); }
    for (let j = shY; j < hipY + 4; j += 6) { c.beginPath(); c.moveTo(-16, j); c.lineTo(18, j); c.stroke(); }
    c.fillStyle = 'rgba(0,0,0,0.16)'; c.fillRect(-16, shY - 6, 8, 60);
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(6, shY + 4); c.lineTo(5, hipY); c.stroke();
    taper(c, 0, shY + 2, 7.5, 1 + Math.sin(phase) * 3, shY + 14, 7, '#2a63a8');

    // veshti tucked up to the knee
    const vg = c.createLinearGradient(-16, hipY, 18, hipY + 40);
    vg.addColorStop(0, '#ffffff'); vg.addColorStop(1, '#d9d4c4');
    c.fillStyle = vg;
    c.beginPath();
    c.moveTo(-13, hipY - 5); c.lineTo(14, hipY - 5);
    c.quadraticCurveTo(20 + fl, hipY + 18, 16 + fl, hipY + 30);
    c.lineTo(-18 - fl * 1.5, hipY + 33);
    c.quadraticCurveTo(-16, hipY + 14, -13, hipY - 5);
    c.fill();
    c.strokeStyle = 'rgba(120,110,90,0.45)'; c.lineWidth = 1;
    for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-8 + i * 6, hipY); c.quadraticCurveTo(-8 + i * 7 + fl, hipY + 16, -10 + i * 7 + fl, hipY + 31); c.stroke(); }
    c.fillStyle = '#d4a017';
    c.beginPath(); c.moveTo(-18 - fl * 1.5, hipY + 30); c.lineTo(16 + fl, hipY + 27); c.lineTo(16 + fl, hipY + 30); c.lineTo(-18 - fl * 1.5, hipY + 33); c.fill();
    c.fillStyle = '#6d3b14'; c.fillRect(-13, hipY - 6, 27, 4);
  } else {
    // blouse (fitted) with gold trim, bare midriff above the saree
    const bl = c.createLinearGradient(-12, shY, 12, hipY);
    bl.addColorStop(0, '#13896a'); bl.addColorStop(1, '#0b6150');
    c.fillStyle = bl;
    c.beginPath();
    c.moveTo(-10, shY + 2);
    c.quadraticCurveTo(0, shY - 4, 11, shY + 2);
    c.quadraticCurveTo(13, shY + 12, 9, shY + 22); // bust line to waist
    c.lineTo(-8, shY + 22);
    c.quadraticCurveTo(-12, shY + 12, -10, shY + 2);
    c.fill();
    c.strokeStyle = '#e0b13a'; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(-8, shY + 22); c.lineTo(9, shY + 22); c.stroke();
    // midriff / waist
    c.fillStyle = L.skin;
    c.fillRect(-8, shY + 22, 17, hipY - shY - 22);
    taper(c, 0, shY + 2, 6.4, 1 + Math.sin(phase) * 3, shY + 12, 6, '#13896a'); // puff sleeve
  }

  // near leg
  const jNear = humanLeg(c, L, hipX, hipY, phase, air, false);

  if (lady) {
    // saree skirt hitched to mid-calf so the stride stays visible; hem follows the knees
    const front = Math.max(jNear.kx, jFar.kx);
    const back = Math.min(jNear.kx, jFar.kx);
    const hemF = { x: 15 + front * 0.55 + fl, y: hipY + 30 + Math.max(0, front) * 0.1 };
    const hemB = { x: -17 + back * 0.5 - fl * 1.6, y: hipY + 32 };
    const sg = c.createLinearGradient(-16, hipY, 18, hipY + 36);
    sg.addColorStop(0, '#d81b60'); sg.addColorStop(1, '#a3144a');
    c.fillStyle = sg;
    c.beginPath();
    c.moveTo(-12, hipY - 7); c.lineTo(13, hipY - 7);
    c.quadraticCurveTo(hemF.x + 5, hipY + 12, hemF.x, hemF.y);
    for (let i = 1; i <= 5; i++) { // wavy hem
      const u = i / 5;
      c.lineTo(hemF.x + (hemB.x - hemF.x) * u, hemF.y + (hemB.y - hemF.y) * u + Math.sin(t * 16 + i * 1.7) * 1.8);
    }
    c.quadraticCurveTo(-15, hipY + 10, -12, hipY - 7);
    c.fill();
    c.strokeStyle = 'rgba(70,0,30,0.4)'; c.lineWidth = 1; // pleats
    for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(-8 + i * 5, hipY - 5); c.quadraticCurveTo(-8 + i * 6 + fl, hipY + 14, hemB.x + 6 + i * ((hemF.x - hemB.x) / 6), hemB.y - 2); c.stroke(); }
    c.strokeStyle = '#e8b93a'; c.lineWidth = 3.2; // gold zari border
    c.beginPath(); c.moveTo(hemF.x, hemF.y - 1); c.lineTo(hemB.x, hemB.y - 1); c.stroke();
    c.fillStyle = '#e8b93a'; c.fillRect(-12, hipY - 8, 25, 3); // waist band
  }

  // near arm
  const armN = humanArm(c, L, 0, shY + 2, phase, false);
  if (lady) { // gold bangles
    c.strokeStyle = '#f2c94c'; c.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(armN.fx - 1, armN.fy - 3 - i * 1.6, 3.6, 0, TAU); c.stroke(); }
  }

  // ---- cloth streaming behind: angavastram (man) / pallu (lady) ----
  const w1 = Math.sin(t * 14) * 5, w2 = Math.sin(t * 11) * 8;
  if (!lady) {
    c.fillStyle = '#c62828';
    c.beginPath();
    c.moveTo(-6, shY - 1); c.lineTo(8, shY + 6);
    c.quadraticCurveTo(-16, shY + 8 + w1, -44, shY + 2 + w2);
    c.quadraticCurveTo(-18, shY - 8, -6, shY - 1);
    c.fill();
    c.strokeStyle = '#ffd54f'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-10, shY + 3); c.quadraticCurveTo(-26, shY + 4 + w1 * 0.8, -42, shY + 3 + w2 * 0.9); c.stroke();
  } else {
    c.fillStyle = '#d81b60';
    c.beginPath();
    c.moveTo(-5, shY - 1); c.lineTo(9, shY + 8);
    c.quadraticCurveTo(-10, shY + 22 + w1, -52, shY + 12 + w2);
    c.quadraticCurveTo(-30, shY - 2 + w1, -5, shY - 1);
    c.fill();
    c.strokeStyle = '#e8b93a'; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(9, shY + 8); c.quadraticCurveTo(-10, shY + 22 + w1, -52, shY + 12 + w2); c.stroke();
  }

  // ---- neck & head ----
  c.fillStyle = L.neck;
  c.fillRect(-3, shY - 9, 9, 11);
  const hx = 3, hy = shY - 19;

  if (lady) {
    // long braid swinging behind (drawn before the head so it hangs from the nape)
    const sway = Math.sin(phase * 2 + 0.8) * 5;
    const bx0 = hx - 8, by0 = hy + 4;
    const bx1 = -12 - sway * 0.6, by1 = shY + 14;
    const bx2 = -22 - sway * 1.6 - 5, by2 = shY + 38;
    taper(c, bx0, by0, 4.2, bx1, by1, 3.8, '#120c09');
    taper(c, bx1, by1, 3.8, bx2, by2, 2, '#120c09');
    c.fillStyle = '#ffffff'; // jasmine garland along the braid
    for (let i = 0; i < 7; i++) {
      const u = i / 6;
      const x = bx0 + (bx1 - bx0) * Math.min(1, u * 1.4) + (bx2 - bx1) * Math.max(0, u * 1.4 - 1);
      const y = by0 + (by1 - by0) * Math.min(1, u * 1.4) + (by2 - by1) * Math.max(0, u * 1.4 - 1);
      c.beginPath(); c.arc(x + 2, y, 2.1, 0, TAU); c.fill();
    }
    c.fillStyle = '#e8b93a';
    c.beginPath(); c.arc(bx2, by2, 2.4, 0, TAU); c.fill();
    taper(c, bx2, by2, 1.8, bx2 - 3 - sway * 0.3, by2 + 9, 1, '#120c09');
  }

  const fg = c.createRadialGradient(hx + 3, hy - 3, 2, hx, hy, 13);
  fg.addColorStop(0, L.face[0]); fg.addColorStop(1, L.face[1]);
  c.fillStyle = fg;
  c.beginPath(); c.ellipse(hx, hy, lady ? 8.8 : 9.5, lady ? 11 : 12, 0.05, 0, TAU); c.fill();
  c.beginPath(); c.ellipse(hx + 9, hy + 2, 2.4, 3.8, 0, 0, TAU); c.fill(); // nose
  c.fillStyle = L.dark;
  c.beginPath(); c.ellipse(hx - 7, hy + 1, 2.4, 3.6, 0, 0, TAU); c.fill(); // ear

  // hair
  c.fillStyle = lady ? '#120c09' : '#16100c';
  c.beginPath();
  if (lady) {
    c.moveTo(hx - 10, hy + 4);
    c.quadraticCurveTo(hx - 13, hy - 14, hx + 3, hy - 13);
    c.quadraticCurveTo(hx + 11, hy - 12, hx + 9, hy - 4);
    c.quadraticCurveTo(hx + 4, hy - 8, hx - 2, hy - 3);
    c.quadraticCurveTo(hx - 6, hy + 2, hx - 10, hy + 4);
  } else {
    c.moveTo(hx - 10, hy + 1);
    c.quadraticCurveTo(hx - 12, hy - 15, hx + 2, hy - 14);
    c.quadraticCurveTo(hx + 11, hy - 14, hx + 10, hy - 6);
    c.quadraticCurveTo(hx + 3, hy - 9, hx - 4, hy - 4);
    c.quadraticCurveTo(hx - 7, hy - 2, hx - 10, hy + 1);
  }
  c.fill();
  if (lady) { // jasmine band in the hair + gold earring
    c.fillStyle = '#fff';
    for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(hx - 8 + i * 3.4, hy - 9 + (i % 2) * 1.5, 1.9, 0, TAU); c.fill(); }
    c.fillStyle = '#f2c94c'; c.beginPath(); c.arc(hx - 6.5, hy + 6, 1.7, 0, TAU); c.fill();
  }

  const scared = state.gap < 170;
  c.fillStyle = '#f4efe6';
  c.beginPath(); c.ellipse(hx + 5, hy - 1, scared ? 3 : 2.4, scared ? 2.8 : 1.8, 0, 0, TAU); c.fill();
  c.fillStyle = '#1b1008'; c.beginPath(); c.arc(hx + 6, hy - 1, 1.3, 0, TAU); c.fill();
  c.strokeStyle = '#14100c'; c.lineWidth = lady ? 1.2 : 1.8;
  c.beginPath(); c.moveTo(hx + 1.5, hy - (scared ? 7 : 5)); c.lineTo(hx + 8, hy - (scared ? 5 : 5.6)); c.stroke();
  if (lady) { // lashes
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(hx + 7.5, hy - 2); c.lineTo(hx + 9.5, hy - 3.4); c.stroke();
    c.fillStyle = '#d32f2f'; c.beginPath(); c.arc(hx + 9.2, hy - 8, 1.4, 0, TAU); c.fill(); // bindi
    c.fillStyle = scared ? '#5a1a1a' : '#c2185b';
    c.beginPath(); c.ellipse(hx + 7, hy + 7.5, scared ? 2 : 2.8, scared ? 2.6 : 1.2, 0, 0, TAU); c.fill();
  } else {
    c.fillStyle = '#14100c';
    c.beginPath(); c.moveTo(hx + 1, hy + 6); c.quadraticCurveTo(hx + 6, hy + 3.5, hx + 11, hy + 5.5); c.quadraticCurveTo(hx + 6, hy + 8, hx + 1, hy + 6); c.fill();
    if (scared) { c.fillStyle = '#3d1410'; c.beginPath(); c.ellipse(hx + 6, hy + 9.5, 2.2, 2.8, 0, 0, TAU); c.fill(); }
    else { c.strokeStyle = '#4a2a18'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(hx + 3, hy + 9); c.lineTo(hx + 8, hy + 9); c.stroke(); }
    c.strokeStyle = '#f2efe6'; c.lineWidth = 1.2; // vibhuti
    for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(hx + 1, hy - 9 + i * 1.6); c.lineTo(hx + 7, hy - 8.5 + i * 1.6); c.stroke(); }
  }
  if (scared) { c.fillStyle = 'rgba(170,220,255,0.85)'; c.beginPath(); c.ellipse(hx - 9, hy - 6 + ((t * 30) % 8), 1.6, 2.6, 0, 0, TAU); c.fill(); }
  c.restore();
  c.globalAlpha = 1;
}

function tigerLeg(c, sx, sy, phase, front, far, gnd) {
  const stride = front ? 34 : 30, lift = 30;
  const fx = sx - stride * Math.cos(phase);
  const fy = gnd - lift * Math.max(0, Math.sin(phase));
  const l1 = front ? 40 : 46, l2 = front ? 38 : 44;
  // front elbows point backwards, hind knees point forwards
  const j = ik2(sx, sy, fx, fy - 8, l1, l2, front ? 1 : -1);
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

function drawTigerFigure(c, o) {
  const { phase, t } = o;
  const gnd = 0; // local coordinates: the ground is y = 0
  // suspension: the body rises while the legs are gathered or fully stretched and sinks on contact
  const by = -78 + o.crouch + (o.air ? -4 : Math.sin(phase * 2) * 6.5); // body centre line
  const spineTilt = o.air ? -3 : Math.sin(phase) * 4.5;
  const pitch = o.air ? -0.04 : Math.sin(phase + 0.6) * 0.05; // the whole body rocks nose-up / nose-down
  // leg timing: a gallop (bound) on the ground, outstretched "flying gallop" in the air
  const P = o.air
    ? { nf: Math.PI / 2 + 0.55, ff: Math.PI / 2 + 0.25, nh: 0.35, fh: 0.65 }
    : { nf: phase, ff: phase + Math.PI, nh: phase + 0.9, fh: phase + 0.9 + Math.PI };
  c.save();
  c.translate(o.x, o.ground);
  c.scale(o.scale, o.scale);
  if (o.tilt) c.rotate(o.tilt);
  c.translate(-92, by); c.rotate(pitch); c.translate(92, -by); // pivot about the middle of the body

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
  tigerLeg(c, hip.x + 4, hip.y + 10, P.fh, false, true, gnd);
  tigerLeg(c, shoulder.x + 6, shoulder.y + 12, P.ff, true, true, gnd);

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
  tigerLeg(c, hip.x - 2, hip.y + 8, P.nh, false, false, gnd);
  tigerLeg(c, shoulder.x + 2, shoulder.y + 10, P.nf, true, false, gnd);

  // ---- head ----
  const hy = by - 20 - (o.air ? 4 : Math.sin(phase) * 3);
  const open = o.open;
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


// ---------- elephant (temple elephant with decorated forehead and cloth) ----------

function elephantLeg(c, hx, hy, phase, far, big) {
  const stride = 26, lift = 22;
  const swing = smoothstep01((Math.sin(phase) - 0.25) / 0.75); // long ground contact: heavy, pillar-like
  const fx = hx - stride * Math.cos(phase);
  const fy = -lift * swing;
  const j = ik2(hx, hy, fx, fy - 6, 47, 47, -1);
  const col = far ? '#57534f' : '#79746f';
  const shade = far ? '#46423f' : '#625e5a';
  taper(c, hx, hy, big ? 25 : 21, j.kx, j.ky, big ? 17 : 15, col);
  taper(c, j.kx, j.ky, 16, j.fx, j.fy + 4, 14, col);
  c.strokeStyle = shade; c.lineWidth = 1.5; c.globalAlpha = 0.6; // skin folds on the knee
  for (let i = -1; i <= 1; i++) { c.beginPath(); c.arc(j.kx, j.ky + i * 5, 13, 0.4, 2.7); c.stroke(); }
  c.globalAlpha = 1;
  // round foot with toenails
  c.fillStyle = shade;
  c.beginPath(); c.ellipse(j.fx + 3, j.fy + 6, 20, 8, swing * 0.3, 0, TAU); c.fill();
  c.fillStyle = '#d9d2c3';
  for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(j.fx + 14 + i * 4, j.fy + 6 + i * 0.5, 2.6, 3.2, 0.3, 0, TAU); c.fill(); }
}

function drawElephantFigure(c, o) {
  const { phase, t } = o;
  const bob = Math.sin(phase * 2) * 2.6;
  const open = o.open;
  c.save();
  c.translate(o.x, o.ground);

  // shadow
  c.fillStyle = 'rgba(0,0,0,0.28)';
  c.beginPath(); c.ellipse(-120, 5, 160, 12, 0, 0, TAU); c.fill();

  const hipP = { x: -196, y: -96 + bob }, shP = { x: -58, y: -96 + bob };
  // lateral-sequence gait (like a fast elephant walk): LH, LF, RH, RF
  const nearHind = phase, nearFront = phase + Math.PI / 2, farHind = phase + Math.PI, farFront = phase + Math.PI * 1.5;

  // tail with tuft
  const tail = Math.sin(t * 4) * 7;
  c.strokeStyle = '#5d5955'; c.lineWidth = 4; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-232, -150 + bob); c.quadraticCurveTo(-250 - tail, -120, -246 - tail * 1.4, -78); c.stroke();
  c.fillStyle = '#2b2623';
  c.beginPath(); c.ellipse(-246 - tail * 1.4, -70, 5, 11, 0.1 + tail * 0.02, 0, TAU); c.fill();

  elephantLeg(c, hipP.x + 6, hipP.y + 8, farHind, true, true);
  elephantLeg(c, shP.x + 6, shP.y + 8, farFront, true, false);

  // body
  const body = () => {
    c.beginPath();
    c.moveTo(-44, -168 + bob);
    c.bezierCurveTo(-80, -188 + bob, -150, -182 + bob, -200, -168 + bob);
    c.bezierCurveTo(-232, -158 + bob, -242, -112 + bob, -226, -84 + bob);
    c.bezierCurveTo(-212, -62 + bob, -170, -58 + bob, -130, -60 + bob);
    c.bezierCurveTo(-100, -58 + bob, -70, -60 + bob, -48, -66 + bob);
    c.bezierCurveTo(-24, -82 + bob, -20, -150 + bob, -44, -168 + bob);
    c.closePath();
  };
  const bg = c.createLinearGradient(0, -190 + bob, 0, -56 + bob);
  bg.addColorStop(0, '#9a948f'); bg.addColorStop(0.45, '#7d7873'); bg.addColorStop(1, '#5c5854');
  body(); c.fillStyle = bg; c.fill();
  c.save(); body(); c.clip();
  const hl = c.createRadialGradient(-120, -150 + bob, 8, -120, -150 + bob, 100);
  hl.addColorStop(0, 'rgba(255,255,255,0.16)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = hl; c.fillRect(-260, -200, 260, 160);
  c.strokeStyle = 'rgba(40,36,33,0.35)'; c.lineWidth = 1.4; // skin wrinkles
  for (let i = 0; i < 14; i++) {
    const x = -50 - i * 14;
    c.beginPath(); c.moveTo(x, -150 + (i % 3) * 14 + bob); c.quadraticCurveTo(x - 8, -120 + (i % 4) * 6 + bob, x - 2, -86 + bob); c.stroke();
  }
  c.restore();

  // decorated cloth over the back (red with gold border and tassels)
  const cw = Math.sin(t * 5) * 2;
  c.fillStyle = '#b3161b';
  c.beginPath();
  c.moveTo(-72, -184 + bob); c.lineTo(-170, -178 + bob);
  c.lineTo(-176 + cw, -112 + bob);
  for (let i = 0; i < 6; i++) c.lineTo(-170 + i * 17 + cw, -112 + (i % 2 ? 7 : 0) + bob);
  c.lineTo(-76 + cw, -118 + bob);
  c.closePath(); c.fill();
  c.strokeStyle = '#f2c94c'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(-170, -178 + bob); c.lineTo(-176 + cw, -112 + bob); c.lineTo(-76 + cw, -118 + bob); c.lineTo(-72, -184 + bob); c.stroke();
  c.fillStyle = '#f2c94c';
  for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(-146 + i * 30, -146 + bob, 6, 0, TAU); c.fill(); }
  c.fillStyle = '#b3161b';
  for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(-146 + i * 30, -146 + bob, 2.6, 0, TAU); c.fill(); }

  elephantLeg(c, hipP.x, hipP.y + 10, nearHind, false, true);
  elephantLeg(c, shP.x, shP.y + 10, nearFront, false, false);

  // ---- head ----
  const hb = bob * 0.6 + Math.sin(phase) * 2;
  // ear (flaps)
  const flap = 0.82 + 0.18 * Math.sin(t * 6 + 1);
  c.save();
  c.translate(-48, -150 + hb);
  c.scale(flap, 1);
  const eg = c.createLinearGradient(-70, -50, 10, 60);
  eg.addColorStop(0, '#8a847f'); eg.addColorStop(1, '#6f6a66');
  c.fillStyle = eg;
  c.beginPath(); c.moveTo(6, -44); c.bezierCurveTo(-30, -66, -76, -40, -72, 4); c.bezierCurveTo(-68, 44, -30, 66, 4, 40); c.closePath(); c.fill();
  c.fillStyle = 'rgba(205,150,150,0.35)'; // pink inner ear
  c.beginPath(); c.moveTo(0, -30); c.bezierCurveTo(-26, -46, -58, -26, -54, 4); c.bezierCurveTo(-50, 32, -24, 46, 0, 28); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(40,36,33,0.5)'; c.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(0, -20 + i * 14); c.quadraticCurveTo(-30, -24 + i * 14, -52, -6 + i * 10); c.stroke(); }
  c.restore();

  // head dome
  const hg = c.createRadialGradient(-6, -180 + hb, 6, -10, -150 + hb, 56);
  hg.addColorStop(0, '#a49e99'); hg.addColorStop(1, '#6d6965');
  c.fillStyle = hg;
  c.beginPath();
  c.moveTo(-46, -138 + hb);
  c.bezierCurveTo(-52, -184 + hb, -10, -204 + hb, 14, -180 + hb);
  c.bezierCurveTo(26, -166 + hb, 28, -150 + hb, 24, -130 + hb);
  c.lineTo(8, -102 + hb);
  c.bezierCurveTo(-14, -96 + hb, -40, -104 + hb, -46, -138 + hb);
  c.fill();
  // brow ridge wrinkle + eye
  c.strokeStyle = 'rgba(40,36,33,0.4)'; c.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(-30 + i * 8, -176 + i * 4 + hb); c.quadraticCurveTo(-10 + i * 6, -164 + hb, -4 + i * 8, -150 + hb); c.stroke(); }
  c.fillStyle = '#1a1411';
  c.beginPath(); c.ellipse(10, -146 + hb, 4.2, 4.6, 0, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.arc(11.4, -147.6 + hb, 1.3, 0, TAU); c.fill();
  c.strokeStyle = '#2b2018'; c.lineWidth = 1.2; // lashes
  for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(7 + i * 3, -150 + hb); c.lineTo(6 + i * 4, -154.5 + hb); c.stroke(); }
  // angry brow when it is close
  if (open > 0.2) { c.strokeStyle = '#3b3430'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -156 + hb); c.lineTo(17, -151 + hb); c.stroke(); }

  // nettipattam: gold forehead ornament with red gems
  c.strokeStyle = '#f2c94c'; c.lineWidth = 7; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-34, -186 + hb); c.quadraticCurveTo(10, -190 + hb, 22, -152 + hb); c.stroke();
  c.strokeStyle = '#b8892a'; c.lineWidth = 1.4;
  c.beginPath(); c.moveTo(-34, -183 + hb); c.quadraticCurveTo(8, -187 + hb, 19, -152 + hb); c.stroke();
  c.fillStyle = '#d32f2f';
  for (const [gx, gy] of [[-18, -187], [-2, -185], [12, -174], [19, -160]]) { c.beginPath(); c.arc(gx, gy + hb, 2.8, 0, TAU); c.fill(); }

  // trunk: segmented, swings while running and rises to trumpet when the player is near
  const segs = 10;
  let tx = 12, ty = -128 + hb;
  let ang = 1.5 - open * 2.3 + Math.sin(t * 3 + phase) * 0.14 * (1 - open);
  const curl = 0.045 + open * 0.14 + Math.sin(t * 2.2) * 0.02;
  let r = 18;
  const pts = [{ x: tx, y: ty, r }];
  for (let i = 0; i < segs; i++) {
    tx += Math.cos(ang) * 12; ty += Math.sin(ang) * 12; ang += curl; r = 18 - i * 1.15;
    pts.push({ x: tx, y: ty, r });
  }
  for (let i = 0; i < segs; i++) taper(c, pts[i].x, pts[i].y, pts[i].r, pts[i + 1].x, pts[i + 1].y, pts[i + 1].r, i % 2 ? '#78736e' : '#7d7873');
  c.strokeStyle = 'rgba(40,36,33,0.45)'; c.lineWidth = 1.3; // trunk rings
  for (let i = 1; i < segs; i++) { c.beginPath(); c.arc(pts[i].x, pts[i].y, pts[i].r * 0.95, ang - 2.2, ang - 0.9); c.stroke(); }
  const tip = pts[segs];
  c.fillStyle = '#3c3733'; c.beginPath(); c.ellipse(tip.x + 1, tip.y + 2, 3.2, 4.4, ang, 0, TAU); c.fill();
  // pink mouth when trumpeting
  if (open > 0.3) { c.fillStyle = '#9c3d46'; c.beginPath(); c.ellipse(8, -104 + hb, 8, 3 + open * 4, 0.2, 0, TAU); c.fill(); }

  // tusks
  c.lineCap = 'round';
  for (const [sx, sy, w, col] of [[2, -112, 7, '#ece4cf'], [-6, -114, 6, '#cfc7b3']]) {
    c.strokeStyle = col; c.lineWidth = w;
    c.beginPath(); c.moveTo(sx, sy + hb); c.quadraticCurveTo(sx + 30, sy + 10 + hb, sx + 40, sy - 14 + hb); c.stroke();
  }
  c.strokeStyle = '#b3a988'; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(4, -114 + hb); c.quadraticCurveTo(34, -102 + hb, 42, -124 + hb); c.stroke();

  // neck bell on a rope
  const sw = Math.sin(phase * 2 + 0.5) * 5;
  c.strokeStyle = '#4b2e12'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(-34, -116 + hb); c.quadraticCurveTo(-48 + sw, -96, -44 + sw, -88); c.stroke();
  c.fillStyle = '#e0a82e';
  c.beginPath(); c.moveTo(-52 + sw, -84); c.quadraticCurveTo(-44 + sw, -100, -36 + sw, -84); c.closePath(); c.fill();
  c.fillStyle = '#5a3a0e'; c.beginPath(); c.arc(-44 + sw, -83, 2.4, 0, TAU); c.fill();

  c.restore();
}


// ---------- dust kicked up by the feet (stateless: puffs drift back as the ground scrolls) ----------
function dust(c, x, ground, dist, strength = 1, scale = 1) {
  for (let i = 0; i < 7; i++) {
    const u = ((dist * 0.85 + i * 36) % 252) / 252; // age 0..1
    c.fillStyle = `rgba(196,156,104,${(1 - u) * 0.3 * strength})`;
    c.beginPath();
    c.arc(x - u * 190 * scale, ground - 3 - u * 24 * scale, (3.5 + u * 15) * scale, 0, TAU);
    c.fill();
  }
}

// ---------- public API ----------

const chaserOpen = (state) => Math.max(0, Math.min(1, (260 - state.gap) / 190));

/** The animal chasing the player (tiger or elephant), drawn behind the runner. */
export function drawChaser(c, state, t, kind) {
  const x = PLAYER_X - tigerVisualGap(state.gap);
  const open = chaserOpen(state);
  if (kind === 'elephant') {
    dust(c, x - 165, GROUND_Y, state.distance, 1.5, 1.6);
    drawElephantFigure(c, { x, ground: GROUND_Y, phase: (state.distance / 26) % TAU, t, open });
  } else {
    dust(c, x - 135, GROUND_Y, state.distance, 1, 1);
    drawTigerFigure(c, { x, ground: GROUND_Y, scale: 1, phase: (state.distance / 32) % TAU, t, open, crouch: 0, air: false });
  }
}

/** The character the player controls. */
export function drawRunner(c, state, t, kind) {
  if (kind === 'tiger') {
    const p = state.player;
    const blink = state.invuln > 0 && Math.floor(t * 14) % 2 === 0;
    if (blink) c.globalAlpha = 0.45;
    const scale = 0.62;
    const air = !p.onGround;
    if (!air) dust(c, PLAYER_X - 30, GROUND_Y, state.distance, 0.8, 0.6);
    drawTigerFigure(c, {
      x: PLAYER_X + 57, ground: GROUND_Y - p.y, scale,
      phase: (state.distance / (32 * scale)) % TAU, t,
      open: state.gap < 170 ? 0.5 : 0.18, // panting; wider when the elephant is close
      crouch: p.sliding ? 42 : 0, air,
      tilt: (state.stumble > 0 ? Math.sin(t * 40) * 0.06 : 0) + (air ? -0.05 : 0),
    });
    c.globalAlpha = 1;
  } else {
    if (state.player.onGround && !state.player.sliding) dust(c, PLAYER_X - 12, GROUND_Y, state.distance, 0.7, 0.5);
    drawHuman(c, state, t, kind === 'lady' ? 'lady' : 'man');
  }
}

/** Little animated scene used on the character-select cards. */
export function drawPreview(c, w, h, characterId, t) {
  const ch = CHARACTERS[characterId] ?? CHARACTERS.man;
  const s = 0.4;
  const state = {
    distance: t * 260, gap: 230, invuln: 0, stumble: 0, character: characterId,
    player: { y: 0, vy: 0, onGround: true, sliding: false },
  };
  c.clearRect(0, 0, w, h);
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#9fd6f5'); g.addColorStop(1, '#fff1c9');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#7bb342'; c.fillRect(0, h - 26, w, 8);
  c.fillStyle = '#c1844a'; c.fillRect(0, h - 18, w, 18);
  c.save();
  c.translate(w * 0.58 - PLAYER_X * s, h - 14 - GROUND_Y * s);
  c.scale(s, s);
  drawChaser(c, state, t, ch.chaser);
  drawRunner(c, state, t, ch.runner);
  c.restore();
}
