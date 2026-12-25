// The man and the lady. The run cycle is built from sprint keyframes (hip angle and knee bend through one
// stride), with the standing foot planted on the ground, a true flight phase and counter-swinging arms.
import { TAU, shape, paint, inside, vertical, line, dot, oval, glowSpot, ik2, keyframes, clamp, lerp, smooth, wrap } from './shapes.js';

/** Ground distance (px) covered by one full stride (both legs). */
export const HUMAN_STRIDE = 250;

const L1 = 32, L2 = 32, ANKLE = 4.5, TORSO = 37;
const RAD = Math.PI / 180;

// [phase, thigh angle from vertical (forward +), knee bend], right foot strikes at 0
const RUN = [
  [0.00, 30, 22], [0.09, 10, 42], [0.20, -20, 24], [0.31, -34, 60], [0.44, -20, 112],
  [0.57, 14, 126], [0.70, 52, 102], [0.83, 62, 58], [0.93, 46, 20],
];

const LOOK = {
  man: {
    skin: '#a9693f', skinShade: '#8a5130', far: '#7a4529', line: '#2a140b', width: 1, hair: '#17100c',
    top: ['#3d86c9', '#1f5590'], topFar: '#1a4676', cloth: '#f7f4ea', clothShade: '#d8d2c0', trim: '#c9971c',
  },
  lady: {
    skin: '#bd7c50', skinShade: '#9d603c', far: '#8b5434', line: '#2a120c', width: 0.88, hair: '#130c0a',
    top: ['#12a083', '#0a6b57'], topFar: '#08584a', cloth: '#e0246a', clothShade: '#a81550', trim: '#f0c14b',
  },
};

/** Joint positions of one leg. `hip` is in local coords where y = 0 is the ground. */
function legJoints(hip, pose) {
  const j = ik2(hip.x, hip.y, pose.x, pose.y, L1, L2, -1); // knee leads forward
  return { hip, knee: { x: j.kx, y: j.ky }, ankle: { x: j.fx, y: j.fy }, foot: pose.foot };
}

function runPose(hip, u) {
  const [th, knee] = keyframes(RUN, u);
  const a = th * RAD, b = (th - knee) * RAD;
  let x = hip.x + L1 * Math.sin(a) + L2 * Math.sin(b);
  let y = hip.y + L1 * Math.cos(a) + L2 * Math.cos(b);
  const w = wrap(u + 0.05) - 0.05; // -0.05 .. 0.95
  const planted = smooth((w + 0.045) / 0.05) * smooth((0.255 - w) / 0.06);
  y = Math.min(lerp(y, -ANKLE, planted), -ANKLE);
  const trail = clamp(-b * 0.75, -0.25, 1.35); // toes point down when the shin trails behind
  return { x, y, foot: lerp(trail, 0, planted) };
}

/** Leaping: knees drive up on the way up, legs reach forward to land on the way down. */
function airPose(hip, far, rise) {
  const up = far ? [-26, 82] : [64, 106];
  const down = far ? [-4, 46] : [34, 26];
  const th = lerp(down[0], up[0], rise) * RAD;
  const b = th - lerp(down[1], up[1], rise) * RAD;
  return {
    x: hip.x + L1 * Math.sin(th) + L2 * Math.sin(b),
    y: hip.y + L1 * Math.cos(th) + L2 * Math.cos(b),
    foot: clamp(-b * 0.55, -0.35, 1),
  };
}

function drawFoot(c, L, leg, far) {
  c.save();
  c.translate(leg.ankle.x, leg.ankle.y);
  c.rotate(leg.foot);
  const k = L.width;
  const foot = shape().blob([[-4 * k, -2], [1, -3.5 * k], [7, -1], [13 * k, 2], [12 * k, 4.4], [2, 4.6], [-4.5 * k, 3.4]]);
  paint(c, foot, far ? L.far : L.skin, L.line, 1.2);
  line(c, '#4a2a17', 2.2, -4 * k, 4.6, 12.5 * k, 4.4); // leather chappal sole
  line(c, '#4a2a17', 1.4, 2, -3, 8, 3.5);
  c.restore();
}

function drawLeg(c, L, leg, far) {
  const { hip, knee, ankle } = leg;
  const k = L.width;
  const calf = { x: lerp(knee.x, ankle.x, 0.3) - 1.4, y: lerp(knee.y, ankle.y, 0.3) };
  const s = shape().chain([
    [hip.x, hip.y, 9 * k], [lerp(hip.x, knee.x, 0.45), lerp(hip.y, knee.y, 0.45), 8 * k], [knee.x, knee.y, 4.8 * k],
  ]).chain([[knee.x, knee.y, 4.8 * k], [calf.x, calf.y, 6 * k], [ankle.x, ankle.y, 2.7 * k]]);
  paint(c, s, far ? L.far : L.skin, L.line);
  if (!far) inside(c, s, () => {
    line(c, 'rgba(90,40,15,0.35)', 3, knee.x - 4, knee.y + 3, calf.x - 6, calf.y + 4, ankle.x - 3, ankle.y - 3);
    line(c, 'rgba(255,205,160,0.35)', 2.2, knee.x + 3, knee.y + 4, lerp(knee.x, ankle.x, 0.5) + 3, lerp(knee.y, ankle.y, 0.5), ankle.x + 2, ankle.y - 4);
  });
  drawFoot(c, L, leg, far);
}

/** Arm swinging opposite to the leg on the same side; elbow stays bent like a runner's. */
function armJoints(sh, angle) {
  const a = angle * RAD;
  const bend = (84 + 0.3 * angle) * RAD;
  const elbow = { x: sh.x + 20 * Math.sin(a), y: sh.y + 20 * Math.cos(a) };
  const hand = { x: elbow.x + 19 * Math.sin(a + bend), y: elbow.y + 19 * Math.cos(a + bend) };
  return { sh, elbow, hand };
}

function drawArm(c, L, arm, far, lady) {
  const { sh, elbow, hand } = arm;
  const k = L.width;
  const s = shape().chain([[sh.x, sh.y, 5.6 * k], [elbow.x, elbow.y, 3.6 * k], [hand.x, hand.y, 2.6 * k]]).circle(hand.x, hand.y, 3.4 * k);
  paint(c, s, far ? L.far : L.skin, L.line);
  const sleeve = shape().capsule(sh.x, sh.y, 5.6 * k, lerp(sh.x, elbow.x, lady ? 0.38 : 0.55), lerp(sh.y, elbow.y, lady ? 0.38 : 0.55), 4.3 * k);
  paint(c, sleeve, far ? L.topFar : L.top[0], L.line, 1.2);
  if (lady && !far) {
    for (let i = 0; i < 3; i++) {
      const t = 0.74 + i * 0.07;
      dot(c, lerp(elbow.x, hand.x, t), lerp(elbow.y, hand.y, t), 2.5, i === 1 ? '#c62828' : '#f2c94c');
    }
  }
}

function drawTorso(c, L, hip, lean, lady) {
  const d = { x: Math.sin(lean), y: -Math.cos(lean) }; // up the spine
  const f = { x: Math.cos(lean), y: Math.sin(lean) }; // out of the chest
  const k = L.width;
  const at = (up, out) => [hip.x + d.x * up + f.x * out * k, hip.y + d.y * up + f.y * out * k];
  const body = shape().blob([
    at(-4, -7), at(9, -8.5), at(22, -9.5), at(34, -11), at(TORSO + 5, -5), at(TORSO + 5, 5),
    at(29, lady ? 13.5 : 11.5), at(19, lady ? 8 : 9.5), at(9, lady ? 6.5 : 8), at(-4, 8),
  ]);
  if (!lady) {
    paint(c, body, vertical(c, hip.y - TORSO - 6, hip.y, L.top[0], L.top[1]), L.line);
    inside(c, body, () => {
      for (let i = -24; i <= 24; i += 7) line(c, 'rgba(255,255,255,0.22)', 1.3, ...at(-8, i), ...at(TORSO + 8, i));
      for (let j = -4; j <= TORSO + 6; j += 8) line(c, 'rgba(255,255,255,0.22)', 1.3, ...at(j, -20), ...at(j, 20));
      const sh = shape().blob([at(-8, -20), at(TORSO + 8, -20), at(TORSO + 8, -4), at(16, -3), at(-8, -2)]);
      c.fillStyle = 'rgba(0,15,45,0.3)'; c.fill(sh.path);
    });
    line(c, 'rgba(255,255,255,0.75)', 1.2, ...at(TORSO + 2, 5), ...at(4, 7));
    for (const up of [30, 21, 12]) dot(c, ...at(up, 7.2), 1, '#eef3ff');
  } else {
    paint(c, body, L.skin, L.line); // bare midriff
    inside(c, body, () => {
      const blouse = shape().blob([at(17, -22), at(TORSO + 10, -22), at(TORSO + 10, 24), at(17, 24)]);
      paint(c, blouse, vertical(c, hip.y - TORSO - 6, hip.y - 16, L.top[0], L.top[1]), null);
      line(c, L.trim, 1.8, ...at(18, -14), ...at(18, 16));
      line(c, 'rgba(0,30,20,0.25)', 6, ...at(20, -9), ...at(TORSO, -9));
    });
  }
}

/** Man: white veshti folded up to the knee. */
function drawVeshti(c, L, hip, near, far, flutter, lean) {
  const end = (leg, t) => ({ x: lerp(leg.hip.x, leg.knee.x, t), y: lerp(leg.hip.y, leg.knee.y, t) });
  const waist = (out, up = 7) => [hip.x + Math.cos(lean) * out + Math.sin(lean) * up, hip.y + Math.sin(lean) * out - Math.cos(lean) * up];
  const a = end(near, 0.88), b = end(far, 0.88);
  const front = a.x > b.x ? a : b, back = a.x > b.x ? b : a;
  const s = shape()
    .chain([[hip.x, hip.y, 10.5], [a.x, a.y, 8]])
    .chain([[hip.x, hip.y, 10.5], [b.x, b.y, 8]])
    .blob([[...waist(-9.5), 1], [...waist(9.5), 1], [front.x + 6, front.y + 2], [(front.x + back.x) / 2, Math.min(front.y, back.y) - 2], [back.x - 6 - flutter, back.y + 3]]);
  paint(c, s, vertical(c, hip.y - 6, hip.y + 34, L.cloth, L.clothShade), '#6d6450', 1.3);
  inside(c, s, () => {
    for (const [p, dx] of [[front, 3], [front, -5], [back, 4], [back, -3]]) line(c, 'rgba(110,100,75,0.5)', 1.1, hip.x, hip.y - 3, lerp(hip.x, p.x, 0.5) + dx, lerp(hip.y, p.y, 0.5) + 3, p.x + dx, p.y + 8);
    for (const leg of [far, near]) {
      const p = end(leg, 0.88);
      const ang = Math.atan2(leg.knee.y - hip.y, leg.knee.x - hip.x) + Math.PI / 2;
      line(c, L.trim, 3.4, p.x - Math.cos(ang) * 13, p.y - Math.sin(ang) * 13, p.x + Math.cos(ang) * 13, p.y + Math.sin(ang) * 13);
    }
  });
  line(c, '#7a4a18', 4.5, ...waist(-9), ...waist(9.5)); // waist fold
}

/** Lady: saree skirt with a gold border, falling around both legs. */
function drawSaree(c, L, hip, near, far, t, lean) {
  const waist = (out, up = 7) => [hip.x + Math.cos(lean) * out + Math.sin(lean) * up, hip.y + Math.sin(lean) * out - Math.cos(lean) * up];
  const point = (leg, k) => ({ x: lerp(leg.knee.x, leg.ankle.x, k), y: lerp(leg.knee.y, leg.ankle.y, k) });
  const a = point(near, 0.48), b = point(far, 0.48);
  const front = a.x > b.x ? a : b, back = a.x > b.x ? b : a;
  const wave = Math.sin(t * 13) * 2.5;
  const s = shape();
  for (const [leg, end] of [[far, b], [near, a]]) s.chain([[hip.x, hip.y, 10.5], [leg.knee.x, leg.knee.y, 8.6], [end.x, end.y, 6.8]]);
  s.blob([
    [...waist(-9, 8), 1], [...waist(9, 8), 1], [lerp(hip.x, front.x, 0.6) + 8, lerp(hip.y, front.y, 0.6)],
    [front.x + 7, front.y + 2, 1], [(front.x + back.x) / 2, (front.y + back.y) / 2 - 6 + wave], [back.x - 8 - wave, back.y + 1, 1],
    [lerp(hip.x, back.x, 0.5) - 10, lerp(hip.y, back.y, 0.5)],
  ]);
  paint(c, s, vertical(c, hip.y - 8, hip.y + 48, L.cloth, L.clothShade), L.line, 1.3);
  inside(c, s, () => {
    for (let i = 0; i < 5; i++) {
      const u = i / 4;
      const x = lerp(back.x - 2, front.x + 2, u), y = lerp(back.y, front.y, u);
      line(c, 'rgba(90,0,40,0.45)', 1.2, hip.x - 6 + i * 3, hip.y - 4, lerp(hip.x, x, 0.45), lerp(hip.y, y, 0.55), x, y + 6);
    }
    for (const end of [a, b]) {
      line(c, L.trim, 5, end.x - 14, end.y + 4, end.x, end.y + 6, end.x + 14, end.y + 4);
      line(c, '#8a1141', 1.2, end.x - 14, end.y - 1, end.x, end.y + 1, end.x + 14, end.y - 1);
    }
  });
  line(c, L.trim, 3.6, ...waist(-9), ...waist(9));
}

/** Cloth streaming behind: the man's red towel or the lady's pallu. */
function drawStreamer(c, L, sh, t, lady, speed) {
  const w1 = Math.sin(t * 13) * 4, w2 = Math.sin(t * 13 - 1.6) * 7;
  const len = lady ? 52 : 36;
  const col = lady ? L.cloth : '#cf2a27';
  const s = shape().blob([
    [sh.x + 6, sh.y + 2, 1], [sh.x - 2, sh.y - 3], [sh.x - len * 0.5, sh.y - 3 + w1], [sh.x - len * speed, sh.y - 1 + w2, 1],
    [sh.x - len * speed + 4, sh.y + 8 + w2, 1], [sh.x - len * 0.5, sh.y + 6 + w1], [sh.x - 4, sh.y + 5],
  ]);
  paint(c, s, col, L.line, 1.2);
  inside(c, s, () => {
    line(c, L.trim, 2.4, sh.x + 6, sh.y + 4, sh.x - len * 0.5, sh.y + 6 + w1, sh.x - len - 4, sh.y + 7 + w2);
    line(c, 'rgba(0,0,0,0.18)', 3, sh.x, sh.y + 2, sh.x - len * 0.5, sh.y + w1, sh.x - len, sh.y + 2 + w2);
  });
}

function drawBraid(c, L, head, sh, u, t) {
  const sway = Math.sin(u * TAU * 2 + 0.8) * 4 + Math.sin(t * 9) * 1.5;
  const p0 = { x: head.x - 9, y: head.y + 3 };
  const p1 = { x: sh.x - 17 - sway * 0.5, y: Math.min(sh.y + 9, -10) };
  const p2 = { x: sh.x - 27 - sway * 1.5, y: Math.min(sh.y + 30, -8) };
  const s = shape().chain([[p0.x, p0.y, 4.8], [p1.x, p1.y, 4.4], [p2.x, p2.y, 2.4]]);
  paint(c, s, L.hair, '#000', 1);
  for (let i = 1; i < 8; i++) {
    const k = i / 8;
    const q = k < 0.5 ? { x: lerp(p0.x, p1.x, k * 2), y: lerp(p0.y, p1.y, k * 2) } : { x: lerp(p1.x, p2.x, k * 2 - 1), y: lerp(p1.y, p2.y, k * 2 - 1) };
    line(c, 'rgba(150,120,110,0.45)', 1, q.x - 3, q.y - 2, q.x + 3, q.y + 1);
  }
  dot(c, p2.x, p2.y, 2.6, L.trim);
  paint(c, shape().capsule(p2.x, p2.y + 2, 1.6, p2.x - 6, Math.min(p2.y + 10, -4), 3), L.hair, null);
}

function drawHead(c, L, head, tilt, lady, scared) {
  c.save();
  c.translate(head.x, head.y);
  c.rotate(tilt);
  c.scale(0.85, 0.85); // adult proportions
  const face = shape().blob([
    [-10, -3], [-7, -11], [1, -13.5], [8, -10.5], [10, -5.5], [9.6, -2.5], [14.4, 2.4, 1], [10.4, 3.6, 1],
    [11, 6], [9.4, 7.6], [10, 10], [6, 12.6], [-1, 10.6], [-7, 7],
  ]);
  paint(c, face, L.skin, L.line);
  inside(c, face, () => {
    glowSpot(c, 6, 1, 10, 'rgba(255,200,150,0.45)');
    glowSpot(c, -5, 10, 11, 'rgba(90,35,10,0.45)');
  });
  // ear
  oval(c, -3, 0.5, 2.8, 3.8, -0.15, L.skin);
  line(c, L.skinShade, 1.1, -4, -1.5, -1, 0, -3, 2.5);
  if (lady) { dot(c, -3, 5, 1.9, '#f2c94c'); dot(c, -3, 8, 1.2, '#f2c94c'); }

  // eye and brow
  oval(c, 5.6, -3, scared ? 2.8 : 2.4, scared ? 2.5 : 1.7, 0, '#fbf6ee');
  dot(c, 6.4, -3, 1.35, '#1a0e07');
  line(c, '#160d08', lady ? 1.1 : 1.8, 2, scared ? -8 : -6.4, 5.6, scared ? -8.6 : -7.6, 9.4, scared ? -6 : -6);
  if (lady) line(c, '#160d08', 1.1, 3, -3.6, 6, -5.6, 9.2, -4.4);
  // mouth
  if (scared) oval(c, 8.8, 7.8, 1.9, 2.4, -0.2, '#4a1210');
  else line(c, lady ? '#a8234b' : '#5c2a1a', lady ? 2 : 1.2, 6.4, 7.4, 8.4, 8, 10.4, 7.2);

  // hair
  const hair = lady
    ? shape().blob([[-10, 6], [-13, -4], [-9, -13], [1, -16], [9, -12.5], [10, -7.5, 1], [3, -9.5], [-3, -6], [-5.5, 0], [-6, 6]])
    : shape().blob([[-10, 3], [-12.5, -6], [-8, -14], [2, -17], [11, -14], [13, -9, 1], [8, -9.5], [2, -9], [-3, -6], [-5, -1], [-8, 3]]);
  paint(c, hair, L.hair, '#000', 1);
  line(c, 'rgba(150,125,115,0.6)', 1.4, -7, -10, 0, -15, 7, -12.5);

  if (lady) {
    for (let i = 0; i < 6; i++) dot(c, -10 + i * 1.3 + (i > 2 ? i - 2 : 0) * 1.6, -3 - i * 2 + (i > 2 ? i - 2 : 0) * 1.2, 2, '#fffdf2'); // malli in the hair
    dot(c, 9, -7.6, 1.3, '#d1221f'); // pottu
    dot(c, 13, 3.2, 0.9, '#f2c94c'); // nose stud
  } else {
    // mustache and vibhuti
    paint(c, shape().blob([[5, 5.6], [10, 4.2], [13, 5.8, 1], [10.4, 6.4], [6, 7.2]]), '#140d09', null);
    for (let i = 0; i < 3; i++) line(c, 'rgba(245,240,230,0.9)', 0.9, 4, -11 + i * 1.5 + 1, 9.6, -10.4 + i * 1.5 + 1);
  }
  c.restore();
}

/**
 * o: { x, ground (y of the feet), u (stride phase 0..1), kind: 'man'|'lady', air, vy, sliding, stumble, scared, t }
 */
export function drawHuman(c, o) {
  const lady = o.kind === 'lady';
  const L = LOOK[o.kind] ?? LOOK.man;
  const { t } = o;
  const u = wrap(o.u);
  c.save();
  c.translate(o.x, o.ground);

  let hip, lean, near, far, armNear, armFar;
  if (o.sliding) {
    hip = { x: -3, y: -14 };
    lean = -1.12;
    near = legJoints(hip, { x: 53, y: -7, foot: -0.5 });
    far = legJoints(hip, { x: 43, y: -5, foot: 0.3 });
    armNear = -58; armFar = 62;
  } else if (o.air) {
    const rise = smooth(clamp((o.vy + 500) / 1100));
    hip = { x: -2, y: -58 };
    lean = lerp(0.1, 0.24, rise);
    near = legJoints(hip, airPose(hip, false, rise));
    far = legJoints(hip, airPose(hip, true, rise));
    armNear = lerp(30, -48, rise); armFar = lerp(10, 92, rise);
  } else {
    // hips sink when a foot lands and rise while both feet are off the ground
    hip = { x: -2, y: -(59 + 3.6 * (1 - Math.cos(TAU * 2 * (u - 0.09)))) };
    lean = 0.22;
    near = legJoints(hip, runPose(hip, u));
    far = legJoints(hip, runPose(hip, u + 0.5));
    armNear = -0.9 * keyframes(RUN, u)[0] + 10;
    armFar = -0.9 * keyframes(RUN, u + 0.5)[0] + 10;
  }
  if (o.stumble > 0) lean += Math.sin(t * 38) * 0.16;

  const sh = { x: hip.x + Math.sin(lean) * TORSO, y: hip.y - Math.cos(lean) * TORSO };
  const headLean = o.sliding ? -0.55 : lean * 0.55;
  const head = { x: sh.x + Math.sin(headLean) * 17 + 2, y: sh.y - Math.cos(headLean) * 17 };
  const shNear = { x: sh.x - 1, y: sh.y + 3 }, shFar = { x: sh.x + 2, y: sh.y + 2 };

  drawArm(c, L, armJoints(shFar, armFar), true, lady);
  drawLeg(c, L, far, true);
  paint(c, shape().capsule(sh.x + 1, sh.y - 1, 4.8 * L.width, head.x - 2, head.y + 5, 4.6 * L.width), L.skinShade, L.line, 1.2); // neck
  if (lady) drawBraid(c, L, head, sh, u, t);
  drawTorso(c, L, hip, lean, lady);
  drawLeg(c, L, near, false);
  if (lady) drawSaree(c, L, hip, near, far, t, lean);
  else drawVeshti(c, L, hip, near, far, o.air ? 6 : 2 + Math.sin(t * 12) * 2, lean);
  drawStreamer(c, L, { x: sh.x - 1, y: sh.y + 1 }, t, lady, 1);
  if (lady && !o.sliding) {
    // pallu drawn across the chest to the shoulder
    const pallu = shape().chain([[hip.x + 8, hip.y - 9, 3.4], [sh.x + 2, sh.y + 10, 5], [sh.x - 4, sh.y + 2, 4.4]]);
    paint(c, pallu, L.cloth, L.line, 1);
    inside(c, pallu, () => line(c, L.trim, 2, hip.x + 11, hip.y - 8, sh.x + 6, sh.y + 9, sh.x - 1, sh.y));
  }
  drawHead(c, L, head, headLean * 0.3 - 0.03, lady, o.scared);
  drawArm(c, L, armJoints(shNear, armNear), false, lady);

  if (o.scared) {
    const fall = (t * 34) % 14;
    oval(c, head.x - 14, head.y - 8 + fall, 1.8, 2.8, 0.3, 'rgba(190,230,255,0.9)');
  }
  c.restore();
}
