// Canvas renderer: everything is drawn procedurally, so there are no image assets to load.
import { W, H, GROUND_Y, PLAYER_X, CATCH_GAP, STAND_H } from './logic.js';

const TAU = Math.PI * 2;

/** Map the logical tiger gap to how far (px) the tiger's head is drawn from the man. */
export function tigerVisualGap(gap) {
  return 40 + (gap - CATCH_GAP) * 0.5;
}

function wrapX(offset, period) {
  return -(((offset % period) + period) % period);
}

function drawSky(c, t) {
  const g = c.createLinearGradient(0, 0, 0, GROUND_Y);
  g.addColorStop(0, '#f6a23c');
  g.addColorStop(0.55, '#ffcf70');
  g.addColorStop(1, '#fff0c2');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // sun
  c.fillStyle = 'rgba(255,245,200,0.35)';
  c.beginPath();
  c.arc(720, 170, 120, 0, TAU);
  c.fill();
  c.fillStyle = '#ffe9a0';
  c.beginPath();
  c.arc(720, 170, 70, 0, TAU);
  c.fill();
  // drifting birds
  c.strokeStyle = '#7a3b12';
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
    c.fillStyle = '#5a1f10';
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

function limb(c, x1, y1, x2, y2, w, col) {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
}

function drawMan(c, state, t) {
  const p = state.player;
  const feetY = GROUND_Y - p.y;
  const phase = (state.distance / 34) % TAU;
  const air = !p.onGround;
  const blink = state.invuln > 0 && Math.floor(t * 14) % 2 === 0;
  if (blink) c.globalAlpha = 0.45;
  c.save();
  c.translate(PLAYER_X, feetY);
  if (p.sliding) c.rotate(-1.25);
  if (state.stumble > 0) c.rotate(Math.sin(t * 40) * 0.06);
  const skin = '#8d5a3b';

  // legs
  const s = air ? 0.9 : Math.sin(phase);
  const c2 = air ? -0.9 : Math.sin(phase + Math.PI);
  limb(c, -3, -38, -3 + s * 18, -4 - Math.max(0, -s) * 12, 9, skin);
  limb(c, 3, -38, 3 + c2 * 18, -4 - Math.max(0, -c2) * 12, 9, skin);

  // veshti (white dhoti) with red-gold border
  c.fillStyle = '#fafafa';
  c.beginPath();
  c.moveTo(-14, -62);
  c.lineTo(14, -62);
  c.lineTo(16 + Math.sin(phase * 2) * 3, -26);
  c.lineTo(-16 - Math.sin(phase * 2) * 3, -22);
  c.closePath();
  c.fill();
  c.fillStyle = '#c62828';
  c.fillRect(-15, -63, 30, 4);

  // arms swing
  limb(c, 0, -80, -4 + c2 * 14, -56, 8, skin);
  limb(c, 0, -80, 4 + s * 14, -56, 8, skin);

  // shirt (maroon)
  c.fillStyle = '#7b1fa2';
  c.beginPath();
  c.roundRect(-13, -92, 26, 34, 6);
  c.fill();

  // angavastram (shoulder cloth) streaming behind
  c.fillStyle = '#ffb300';
  c.beginPath();
  c.moveTo(-8, -90);
  c.lineTo(8, -78);
  c.quadraticCurveTo(-26, -78 + Math.sin(t * 14) * 6, -48, -86 + Math.sin(t * 12) * 8);
  c.quadraticCurveTo(-26, -96, -8, -90);
  c.fill();

  // head
  c.fillStyle = skin;
  c.beginPath();
  c.arc(2, -102, 11, 0, TAU);
  c.fill();
  c.fillStyle = '#1b1b1b';
  c.beginPath();
  c.arc(0, -108, 10, Math.PI, TAU); // hair
  c.fill();
  c.fillRect(6, -104, 7, 3); // moustache
  c.fillStyle = '#fff';
  c.beginPath();
  c.arc(8, -105, 2.5, 0, TAU);
  c.fill();
  c.fillStyle = '#000';
  c.beginPath();
  c.arc(9, -105, 1.2, 0, TAU);
  c.fill();
  c.fillStyle = '#e53935'; // pottu
  c.beginPath();
  c.arc(11, -109, 1.5, 0, TAU);
  c.fill();
  // scared mouth
  if (state.gap < 160) {
    c.fillStyle = '#4a1010';
    c.beginPath();
    c.ellipse(7, -96, 3, 3.5, 0, 0, TAU);
    c.fill();
  }
  c.restore();
  c.globalAlpha = 1;
}

function drawTiger(c, state, t) {
  const headX = PLAYER_X - tigerVisualGap(state.gap);
  const phase = (state.distance / 30 + t * 2) % TAU;
  const bodyY = GROUND_Y - 58 + Math.sin(phase * 2) * 5;
  const leap = Math.sin(phase);
  c.save();
  c.translate(headX, 0);
  // shadow
  c.fillStyle = 'rgba(0,0,0,0.18)';
  c.beginPath();
  c.ellipse(-70, GROUND_Y + 4, 85, 8, 0, 0, TAU);
  c.fill();

  const orange = '#f57c00';
  const dark = '#1a1a1a';

  // tail
  c.strokeStyle = orange;
  c.lineWidth = 9;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-148, bodyY - 6);
  c.quadraticCurveTo(-190, bodyY - 40 + Math.sin(t * 8) * 10, -178, bodyY - 70);
  c.stroke();
  c.strokeStyle = dark;
  c.lineWidth = 9;
  c.beginPath();
  c.moveTo(-178, bodyY - 70);
  c.lineTo(-176, bodyY - 68);
  c.stroke();

  // legs (gallop: back and front pairs reach in/out)
  const leg = (lx, ph, back) => {
    const sw = Math.sin(phase + ph);
    const fx = lx + sw * 30;
    const fy = GROUND_Y - Math.max(0, -Math.cos(phase + ph)) * 20;
    c.strokeStyle = back ? '#d86800' : orange;
    c.lineWidth = 15;
    c.beginPath();
    c.moveTo(lx, bodyY + 8);
    c.lineTo(fx, fy - 4);
    c.stroke();
    c.strokeStyle = '#fff3e0';
    c.lineWidth = 10;
    c.beginPath();
    c.moveTo(fx, fy - 10);
    c.lineTo(fx + 4, fy - 2);
    c.stroke();
  };
  leg(-122, Math.PI, true);
  leg(-18, 0, true);
  leg(-104, 0.3, false);
  leg(-36, Math.PI + 0.3, false);

  // body
  c.fillStyle = orange;
  c.beginPath();
  c.ellipse(-78, bodyY, 76, 36, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#ffe0b2';
  c.beginPath();
  c.ellipse(-78, bodyY + 22, 56, 14, 0, 0, Math.PI);
  c.fill();
  // stripes
  c.strokeStyle = dark;
  c.lineWidth = 6;
  c.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const sx = -128 + i * 17;
    c.beginPath();
    c.moveTo(sx, bodyY - 33);
    c.quadraticCurveTo(sx + 6, bodyY - 8, sx - 2, bodyY + 14);
    c.stroke();
  }

  // head
  const hy = bodyY - 12 - leap * 3;
  c.fillStyle = orange;
  c.beginPath();
  c.ellipse(-4, hy, 36, 31, 0, 0, TAU);
  c.fill();
  // ears
  c.beginPath();
  c.arc(-22, hy - 28, 10, 0, TAU);
  c.arc(10, hy - 30, 10, 0, TAU);
  c.fill();
  c.fillStyle = dark;
  c.beginPath();
  c.arc(-22, hy - 28, 5, 0, TAU);
  c.arc(10, hy - 30, 5, 0, TAU);
  c.fill();
  // face
  c.fillStyle = '#ffe0b2';
  c.beginPath();
  c.ellipse(10, hy + 8, 24, 17, 0, 0, TAU);
  c.fill();
  c.fillStyle = dark;
  c.beginPath(); // nose
  c.moveTo(24, hy + 2);
  c.lineTo(34, hy + 2);
  c.lineTo(29, hy + 10);
  c.fill();
  // roaring mouth: opens as it gets closer
  const open = Math.max(0, Math.min(1, (260 - state.gap) / 200));
  c.fillStyle = '#7f0000';
  c.beginPath();
  c.moveTo(14, hy + 14);
  c.quadraticCurveTo(30, hy + 18 + open * 22, 34, hy + 14);
  c.lineTo(34, hy + 12);
  c.closePath();
  c.fill();
  c.fillStyle = '#fff';
  if (open > 0.15) {
    c.beginPath();
    c.moveTo(20, hy + 14);
    c.lineTo(23, hy + 14 + open * 8);
    c.lineTo(26, hy + 14);
    c.moveTo(28, hy + 14);
    c.lineTo(31, hy + 14 + open * 8);
    c.lineTo(34, hy + 14);
    c.fill();
  }
  // eye
  c.fillStyle = '#ffeb3b';
  c.beginPath();
  c.ellipse(14, hy - 6, 7, 5, 0, 0, TAU);
  c.fill();
  c.fillStyle = dark;
  c.beginPath();
  c.arc(16, hy - 6, 2.5, 0, TAU);
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = dark;
  c.beginPath(); // angry brow
  c.moveTo(4, hy - 16);
  c.lineTo(22, hy - 9);
  c.stroke();
  // head stripes
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(-12, hy - 28);
  c.lineTo(-10, hy - 16);
  c.moveTo(-2, hy - 30);
  c.lineTo(0, hy - 18);
  c.stroke();
  c.restore();
}

/** Draws one frame. `fx` carries visual-only data (shake). */
export function draw(c, state, t, fx = {}) {
  const dist = state.distance;
  c.save();
  if (fx.shake > 0) {
    c.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
  }
  drawSky(c, t);
  drawHills(c, dist);
  drawTemples(c, dist);
  drawPalms(c, dist, t);
  drawPaddy(c, dist);
  drawRoad(c, dist);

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
