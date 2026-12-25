// Canvas renderer: everything is drawn procedurally, so there are no image assets to load.
import { W, H, GROUND_Y, PLAYER_X, GRAVITY, CHARACTERS } from './logic.js';
import { drawChaser, drawRunner } from './characters.js';
import { drawScenery } from './scenery.js';

const TAU = Math.PI * 2;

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

function drawJasmine(c) {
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

// Glows and gradients are costly to build, so each pickup (and the danger vignette) is painted once and reused.
const sprites = new Map();
function sprite(name, w, h, paint) {
  let canvas = sprites.get(name);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    paint(canvas.getContext('2d'));
    sprites.set(name, canvas);
  }
  return canvas;
}

function paintPickup(c, type) {
  c.translate(36, 36);
  const halo = c.createRadialGradient(0, 0, 4, 0, 0, 30);
  halo.addColorStop(0, 'rgba(255,240,150,0.75)');
  halo.addColorStop(1, 'rgba(255,240,150,0)');
  c.fillStyle = halo;
  c.fillRect(-30, -30, 60, 60);
  if (type === 'coconut') drawCoconut(c);
  else if (type === 'banana') drawBananas(c);
  else drawJasmine(c);
}

function drawPickup(c, e, t) {
  const bob = Math.sin(t * 6 + e.x * 0.02) * 3;
  const img = sprite(e.type, 72, 72, (g) => paintPickup(g, e.type));
  c.save();
  c.translate(e.x + e.w / 2, GROUND_Y - e.y - e.h / 2 + bob);
  if (e.type === 'jasmine') c.rotate(Math.sin(t * 2) * 0.2);
  c.drawImage(img, -36, -36);
  c.restore();
}

function drawDanger(c, danger) {
  const img = sprite('danger', W, H, (g) => {
    const fill = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
    fill.addColorStop(0, 'rgba(180,0,0,0)');
    fill.addColorStop(1, 'rgba(180,0,0,0.45)');
    g.fillStyle = fill;
    g.fillRect(0, 0, W, H);
  });
  c.globalAlpha = danger;
  c.drawImage(img, 0, 0);
  c.globalAlpha = 1;
}

/**
 * The game runs in fixed ticks, but the screen may refresh between them. Move things on by the `lead` seconds
 * not yet simulated so motion is even on every display. Only for drawing: the real state is not touched.
 */
function ahead(state, lead) {
  if (!(lead > 0) || state.status !== 'running') return state;
  const d = state.speed * (state.stumble > 0 ? 0.55 : 1) * lead;
  const p = state.player;
  const y = p.onGround ? p.y : Math.max(0, p.y + (p.vy - (GRAVITY * lead) / 2) * lead);
  return {
    ...state,
    gaitKey: state, // the running animation belongs to the real run
    distance: state.distance + d,
    player: { ...p, y },
    entities: state.entities.map((e) => ({ ...e, x: e.x - d })),
  };
}

/** Draws one frame. `fx` carries visual-only data: shake, day/night phase, effects, frame time and tick lead. */
export function draw(c, real, t, fx = {}) {
  const state = ahead(real, fx.lead);
  const dist = state.distance;
  c.save();
  if (fx.shake > 0) {
    c.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
  }
  drawScenery(c, dist, t, fx.phase ?? 0, fx.settle);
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

  const danger = Math.max(0, Math.min(1, (180 - state.gap) / 130));
  if (danger > 0) drawDanger(c, danger); // red edges when the chaser is close
  c.restore();
}
