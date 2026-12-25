// Tiger and cheetah. The gallop follows a real big-cat footfall order: both hind feet strike, the body
// stretches out through the air, the front feet land, then the legs gather under an arched back.
import { TAU, shape, paint, inside, vertical, line, dot, oval, glowSpot, ik2, clamp, lerp, smooth, wrap, mix } from './shapes.js';

const DUTY = 0.22; // share of the stride each paw spends on the ground

const SPECIES = {
  tiger: {
    stride: 330,
    shoulder: { x: -20, y: -73 }, hip: { x: -117, y: -76 },
    fore: { l1: 34, l2: 36, l3: 16, r: [15, 9.2, 6.6, 7.6], front: 42, rear: -30, lift: 32 },
    hind: { l1: 36, l2: 36, l3: 25, r: [20, 10.5, 6, 7.4], front: 40, rear: -42, lift: 34 },
    back: 21, chest: 27, tuck: 19, arch: 7, reach: 10,
    coat: ['#d2690d', '#ee8620', '#f5a23c'], far: '#a9540f', farPaw: '#cdbb99', belly: '#fbeed3', line: '#2b1204',
    tail: { len: 86, r0: 7, r1: 5 }, head: 1,
  },
  cheetah: {
    stride: 370,
    shoulder: { x: -20, y: -76 }, hip: { x: -108, y: -79 },
    fore: { l1: 37, l2: 39, l3: 16, r: [10, 6, 4, 5], front: 48, rear: -34, lift: 36 },
    hind: { l1: 37, l2: 39, l3: 27, r: [14.5, 7.4, 3.8, 4.8], front: 48, rear: -48, lift: 38 },
    back: 16, chest: 29, tuck: 6, arch: 11, reach: 17,
    coat: ['#cf8f2c', '#eab14a', '#f6ca6c'], far: '#ad7a2b', farPaw: '#d9c498', belly: '#fdf3da', line: '#33200a',
    tail: { len: 108, r0: 5, r1: 3.6 }, head: 0.82,
  },
};

export const CAT_STRIDE = { tiger: SPECIES.tiger.stride, cheetah: SPECIES.cheetah.stride };

/** Paw position relative to its shoulder/hip through one stride. `land` is the phase it touches down. */
function pawCycle(leg, u, land) {
  const v = wrap(u - land);
  if (v < DUTY) return { x: lerp(leg.front, leg.rear, v / DUTY), y: 0, fold: 0 };
  const w = (v - DUTY) / (1 - DUTY);
  const x = lerp(leg.rear, leg.front, smooth(w)) - Math.sin(TAU * w) * 7 + Math.sin(Math.PI * clamp((w - 0.55) / 0.45)) * 9;
  return { x, y: -leg.lift * Math.sin(Math.PI * Math.pow(w, 0.8)), fold: Math.sin(Math.PI * clamp(w * 1.15)) };
}

function legJoints(spec, root, paw, isHind) {
  const theta = isHind ? lerp(0.42, 1.25, paw.fold) : lerp(0.08, -1.15, paw.fold); // lean of the lowest bone
  const sx = Math.sin(theta) * spec.l3, sy = Math.cos(theta) * spec.l3;
  const j = ik2(root.x, root.y, root.x + paw.x - sx, paw.y - 4 - sy, spec.l1, spec.l2, isHind ? -1 : 1);
  return { root, knee: { x: j.kx, y: j.ky }, ankle: { x: j.fx, y: j.fy }, paw: { x: j.fx + sx, y: j.fy + sy }, fold: paw.fold };
}

function legShape(spec, leg, isHind) {
  const [r0, r1, r2] = spec.r;
  const { root, knee, ankle, paw } = leg;
  const muscle = mix(root, knee, 0.42);
  const fore = mix(knee, ankle, 0.3);
  return shape()
    .chain([[root.x, root.y, r0], [muscle.x + (isHind ? 1.5 : -0.5), muscle.y, r0 * (isHind ? 0.86 : 0.74)], [knee.x, knee.y, r1]])
    .chain([[knee.x, knee.y, r1], [fore.x, fore.y, isHind ? r1 * 0.84 : r1 * 0.98], [ankle.x, ankle.y, r2], [paw.x, paw.y, r2 * 0.95]]);
}

function drawPaw(c, P, spec, leg, far) {
  const r = spec.r[3];
  c.save();
  c.translate(leg.paw.x, leg.paw.y);
  c.rotate(leg.fold * 0.85);
  const paw = shape().blob([[-r * 0.9, -r * 0.5], [r * 0.5, -r * 0.8], [r * 1.9, 0], [r * 1.8, r * 0.66, 1], [-r * 0.7, r * 0.72, 1]]);
  paint(c, paw, far ? P.farPaw : P.belly, P.line, 1.2);
  line(c, P.line, 0.9, r * 0.8, r * 0.05, r * 0.95, r * 0.6);
  line(c, P.line, 0.9, r * 1.3, r * 0.1, r * 1.45, r * 0.6);
  c.restore();
}

function drawLeg(c, P, spec, leg, isHind, far, species) {
  const s = legShape(spec, leg, isHind);
  paint(c, s, far ? P.far : vertical(c, leg.root.y - 14, 0, P.coat[1], P.coat[2], P.coat[2]), P.line);
  inside(c, s, () => {
    // pale inner side toward the paw
    line(c, far ? 'rgba(230,215,185,0.55)' : 'rgba(255,240,210,0.85)', spec.r[2] * 1.3, leg.knee.x + 3, leg.knee.y + 7, leg.ankle.x + 2, leg.ankle.y, leg.paw.x + 1, leg.paw.y);
    const spots = [[0.3, -4], [0.55, 4], [0.8, -2]];
    for (const [a, b] of [[leg.root, leg.knee], [leg.knee, leg.ankle]]) {
      for (const [t, off] of spots) {
        const q = mix(a, b, t);
        if (species === 'tiger') {
          const ang = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
          const dx = Math.cos(ang) * 15, dy = Math.sin(ang) * 15;
          line(c, '#1d0f06', 3.2 - t * 1.6, q.x - dx, q.y - dy, q.x + off * 0.3, q.y + 3, q.x + dx * 0.15, q.y + dy * 0.15);
        } else {
          oval(c, q.x + off, q.y, 2, 2.4, 0.3, '#2a1a0a');
          dot(c, q.x - off * 0.8, q.y + 7, 1.4, '#2a1a0a');
        }
      }
    }
  });
  drawPaw(c, P, spec, leg, far);
}

// fixed cheetah spot pattern: [position along the body, depth from the back, radius]
const SPOTS = Array.from({ length: 96 }, (_, i) => [
  ((i * 0.618034) % 1) * 1.24 - 0.12,
  ((i * 0.381966 * 3.7) % 1) * 0.8,
  1.3 + ((i * 7) % 5) * 0.32,
]);

const STRIPES = [ // [position along the body, length, width, lean]
  [-0.05, 20, 2.6, 5], [0.1, 31, 3.2, 4], [0.23, 17, 2.2, 7], [0.36, 36, 3.6, -3], [0.5, 22, 2.4, 5],
  [0.63, 38, 3.6, -5], [0.76, 24, 2.6, -8], [0.89, 38, 3.8, -10], [1.04, 28, 3, -13],
];

function bodyShape(spec, S, H, arch) {
  const M = mix(H, S, 0.5);
  return shape().blob([
    [H.x + 2, H.y + 17], [M.x, M.y + spec.tuck], [S.x - 10, S.y + spec.chest], [S.x + 13, S.y + spec.chest * 0.55],
    [S.x + 23, S.y - 2], [S.x + 22, S.y - 27], [S.x + 4, S.y - spec.back - 6], [S.x - 13, S.y - spec.back - 3 - arch * 0.35],
    [M.x, M.y - spec.back - arch], [H.x + 8, H.y - spec.back - 2], [H.x - 15, H.y - spec.back * 0.45], [H.x - 17, H.y + 8],
  ]);
}

function paintBody(c, P, spec, species, S, H, arch, body) {
  const top = Math.min(S.y, H.y) - spec.back - 12, bottom = Math.max(S.y, H.y) + spec.chest;
  const M = mix(H, S, 0.5);
  c.fillStyle = vertical(c, top, bottom, ...P.coat);
  c.fill(body.path);
  inside(c, body, () => {
    // white underside
    const belly = shape().blob([
      [H.x - 14, H.y + 14], [M.x, M.y + spec.tuck - 9], [S.x - 8, S.y + spec.chest - 13], [S.x + 13, S.y + 4],
      [S.x + 22, S.y - 6], [S.x + 42, S.y + 30], [S.x - 8, S.y + spec.chest + 22], [M.x, M.y + spec.tuck + 24], [H.x - 14, H.y + 46],
    ]);
    c.fillStyle = P.belly;
    c.fill(belly.path);
    glowSpot(c, S.x - 5, S.y - 2, 30, 'rgba(255,205,120,0.55)'); // shoulder
    glowSpot(c, H.x + 2, H.y - 4, 33, 'rgba(255,205,120,0.5)'); // haunch
    line(c, 'rgba(90,35,0,0.28)', 5, S.x - 22, S.y - 14, S.x + 2, S.y - 2, S.x - 8, S.y + 24);
    line(c, 'rgba(90,35,0,0.3)', 6, H.x + 6, H.y - 16, H.x + 34, H.y + 2, H.x + 18, H.y + 26);

    const along = (t) => ({ x: lerp(H.x, S.x, t), y: lerp(H.y, S.y, t) - spec.back - arch * 4 * t * (1 - t) * 0.5 - 5 });
    if (species === 'tiger') {
      c.fillStyle = '#1d0f06';
      STRIPES.forEach(([t, len, w, lean], i) => {
        const p = along(t);
        c.beginPath();
        c.moveTo(p.x - w, p.y);
        c.quadraticCurveTo(p.x + lean * 0.2 - 3, p.y + len * 0.6, p.x + lean * 1.3, p.y + len + 5);
        c.quadraticCurveTo(p.x + lean * 0.4 + w, p.y + len * 0.5, p.x + w, p.y);
        c.fill();
        if (i % 2) line(c, '#1d0f06', 2.6, p.x + 8, p.y + len * 0.75, p.x + 12, p.y + len, p.x + 9 + lean * 0.4, p.y + len + 14);
      });
    } else {
      for (const [t, v, r] of SPOTS) {
        const p = along(t);
        oval(c, p.x, p.y + 5 + v * (spec.back + spec.chest * 0.85), r * 1.1, r, 0.4, '#2a1a0a');
      }
      line(c, 'rgba(80,50,10,0.5)', 5, H.x - 6, H.y - spec.back - 2, M.x, M.y - spec.back - arch - 2, S.x, S.y - spec.back - 6);
    }
    line(c, 'rgba(255,225,160,0.55)', 2.4, H.x - 2, H.y - spec.back + 3, M.x, M.y - spec.back - arch + 3, S.x - 4, S.y - spec.back + 1);
  });
}

function drawTail(c, P, spec, species, H, u, t) {
  const { len, r0, r1 } = spec.tail;
  const sway = Math.sin(TAU * u + 1.2), flick = Math.sin(t * 5) * 3;
  const p0 = { x: H.x - 13, y: H.y - spec.back * 0.6 };
  const p1 = { x: p0.x - len * 0.34, y: p0.y + 8 + sway * 6 };
  const p2 = { x: p0.x - len * 0.72, y: p0.y + 10 + sway * 14 };
  const p3 = { x: p0.x - len * 0.93, y: p0.y - 20 + sway * 17 + flick };
  const at = (k) => {
    const a = mix(mix(p0, p1, k), mix(p1, p2, k), k), b = mix(mix(p1, p2, k), mix(p2, p3, k), k);
    return mix(a, b, k);
  };
  const N = 14;
  const pts = Array.from({ length: N + 1 }, (_, i) => { const p = at(i / N); return [p.x, p.y, lerp(r0, r1, i / N)]; });
  const s = shape().chain(pts);
  paint(c, s, P.coat[1], P.line);
  inside(c, s, () => {
    for (let i = 2; i <= N; i++) {
      const [x, y, r] = pts[i], [px, py] = pts[i - 1];
      const a = Math.atan2(y - py, x - px) + Math.PI / 2;
      const dx = Math.cos(a) * (r + 2), dy = Math.sin(a) * (r + 2);
      if (species === 'tiger' ? i % 2 === 0 : i > 8 && i % 2 === 0) line(c, '#1d0f06', 3.4, x - dx, y - dy, x + dx, y + dy);
      else if (species === 'cheetah' && i <= 8) { dot(c, x, y - r * 0.4, 1.8, '#2a1a0a'); dot(c, x - 3, y + r * 0.5, 1.4, '#2a1a0a'); }
    }
  });
  // tip: black on the tiger, white on the cheetah
  paint(c, shape().chain([pts[N - 2], pts[N - 1], pts[N]]), species === 'tiger' ? '#1d0f06' : '#fff8e8', P.line, 1);
}

function drawHead(c, P, species, at, scale, open, t, tilt) {
  const tiger = species === 'tiger';
  c.save();
  c.translate(at.x, at.y);
  c.scale(scale, scale);
  c.rotate(tilt);
  const jaw = open * 0.55;
  const ear = (x, y, far) => {
    const k = tiger ? 1 : 0.84;
    const e = shape().blob([[x - 6 * k, y + 6], [x - 7 * k, y - 2 * k], [x - 3 * k, y - 7 * k], [x + 2 * k, y - 6 * k], [x + 6 * k, y + 4]]);
    paint(c, e, far ? P.far : P.coat[1], P.line, 1.3);
    if (far) return;
    inside(c, e, () => {
      oval(c, x + 1, y + 1.5, 2.6 * k, 4.6 * k, -0.35, '#c98a72'); // inner ear
      line(c, '#2a1608', 3, x - 7 * k, y + 1, x - 6 * k, y - 7 * k, x + 1, y - 7 * k); // dark rim
    });
  };
  ear(6, -22, true);

  // lower jaw, hinged behind the cheek
  c.save();
  c.translate(8, 6);
  c.rotate(jaw);
  if (open > 0.05) {
    const mouth = shape().blob([[-2, -2, 1], [30, -1], [30, 6, 1], [2, 9]]);
    paint(c, mouth, '#6d0f16', null);
    oval(c, 17, 5.5, 12, 3.4, 0.05, '#d9606e'); // tongue
  }
  const lower = shape().blob([[-8, 2], [6, 8], [27, 6], [32, 8], [29, 13], [18, 15.5], [2, 15], [-9, 10]]);
  paint(c, lower, P.belly, P.line);
  if (open > 0.12) {
    c.fillStyle = '#fffaf0';
    c.beginPath(); c.moveTo(24, 7); c.lineTo(27, -2); c.lineTo(30, 7); c.fill();
    for (let i = 0; i < 3; i++) dot(c, 13 + i * 4, 7, 1.4, '#fffaf0');
  }
  c.restore();

  const skull = tiger
    ? shape().blob([[-17, -6], [-12, -19], [2, -24], [14, -19], [22, -10], [34, -6], [41, -2], [42, 5], [37, 10], [24, 9], [10, 8], [2, 14], [-12, 14], [-19, 6]])
    : shape().blob([[-16, -6], [-10, -19], [3, -22], [14, -16], [20, -8], [30, -4], [35, 0], [35, 6], [30, 9], [20, 9], [9, 8], [0, 14], [-12, 13], [-17, 5]]);
  paint(c, skull, vertical(c, -24, 14, P.coat[0], P.coat[1], P.coat[2]), P.line);
  inside(c, skull, () => {
    // muzzle, chin and cheek markings
    oval(c, tiger ? 33 : 28, 6, tiger ? 13 : 11, 8, 0.1, P.belly);
    oval(c, 4, 13, 18, 8, 0.15, P.belly);
    oval(c, 12, -15, 6.5, 3.6, -0.3, P.belly);
    if (tiger) {
      c.fillStyle = '#1d0f06';
      for (const [x, y] of [[-6, -25], [2, -26], [10, -23]]) { c.beginPath(); c.moveTo(x - 3, y); c.quadraticCurveTo(x, y + 6, x + 4, y + 12); c.quadraticCurveTo(x + 2, y + 4, x + 3, y); c.fill(); }
      line(c, '#1d0f06', 3, -20, -6, -10, -5, -2, 1);
      line(c, '#1d0f06', 2.6, -20, 3, -10, 3, -3, 9);
      line(c, '#1d0f06', 2.2, -18, 11, -10, 11, -5, 15);
    } else {
      for (const [x, y] of [[-8, -12], [-2, -18], [5, -19], [-12, -3], [-4, -6], [-9, 4], [0, 2], [2, -12], [-14, 6]]) dot(c, x, y, 1.5, '#2a1a0a');
    }
  });
  if (!tiger) line(c, '#1d0f06', 2.6, 18, -7, 20, 3, 27, 9.5); // tear mark from eye to mouth
  if (tiger) {
    // cheek ruff
    const ruff = shape().blob([[-13, -1, 1], [-4, 6], [-6, 9, 1], [-2, 16], [-10, 15, 1], [-14, 22, 1], [-18, 13], [-26, 15, 1], [-20, 4]]);
    paint(c, ruff, P.belly, P.line, 1.2);
    line(c, '#1d0f06', 2, -17, 4, -13, 9, -13, 15);
  }

  // eye
  const eye = shape().blob([[11, -9.5, 1], [16, -13], [22, -9.5, 1], [17, -6.5]]);
  paint(c, eye, tiger ? '#f6c41c' : '#e8981a', '#1d0f06', 1.4);
  oval(c, 17.4, -9.7, 1.9, 2.7, 0.1, '#120a04');
  dot(c, 15.6, -10.8, 0.9, '#fff');
  line(c, P.line, 2.4, 9, -14.5 - (open > 0.4 ? 1.5 : 0), 23, -11.5); // brow

  // nose, mouth, whiskers
  const nx = tiger ? 41 : 34.5;
  paint(c, shape().blob([[nx - 6, -3], [nx + 1.5, -2.5], [nx + 1, 2], [nx - 2, 4.5, 1]]), tiger ? '#d9717a' : '#2b1a12', P.line, 1);
  line(c, P.line, 1.5, nx - 2, 4.5, nx - 4, 9.5, nx - 12, 8.5);
  line(c, P.line, 1.3, nx - 12, 8.5, 18, 10.5, 9, 7);
  if (open > 0.2) {
    c.fillStyle = '#fffaf0';
    c.beginPath(); c.moveTo(nx - 13, 8.5); c.lineTo(nx - 11, 17); c.lineTo(nx - 8, 9); c.fill();
  }
  for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) dot(c, nx - 12 + i * 3.6, 2 + k * 3.2, 0.7, P.line);
  const twitch = Math.sin(t * 8) * 1.5;
  for (let i = 0; i < 3; i++) line(c, 'rgba(255,255,255,0.9)', 0.9, nx - 9, 3 + i * 2.4, nx - 4, 6 + i * 6 + twitch, nx - 20, 12 + i * 7 + twitch);
  ear(-8, -19, false);
  c.restore();
}

/**
 * o: { x, ground, scale, u (stride phase 0..1), open (mouth 0..1), t, species: 'tiger'|'cheetah',
 *      crouch (px), air, vy, tilt, shadow }
 * Local coordinates: facing +x, ground at y = 0, nose about 40px in front of o.x.
 */
export function drawCat(c, o) {
  const species = o.species ?? 'tiger';
  const spec = SPECIES[species];
  const P = spec;
  const u = wrap(o.u);
  const { t, air } = o;
  const crouch = o.crouch ?? 0;

  // flex: +1 = gathered with an arched back, -1 = stretched out
  const flex = air || crouch ? -0.55 : Math.cos(TAU * (u - 0.9));
  const bob = air || crouch ? 0 : -4.5 * Math.cos(TAU * 2 * (u - 0.38));
  const pitch = air ? clamp(-(o.vy ?? 0) / 6000, -0.12, 0.12) : crouch ? 0 : -0.055 * Math.sin(TAU * (u - 0.02));
  const mid = (spec.shoulder.x + spec.hip.x) / 2;
  const half = (spec.shoulder.x - spec.hip.x) / 2 - flex * spec.reach;
  const S = { x: mid + half, y: spec.shoulder.y + bob + Math.sin(pitch) * half + crouch };
  const H = { x: mid - half + 0, y: spec.hip.y + bob - Math.sin(pitch) * half + crouch - Math.max(0, flex) * 2 };
  const arch = flex > 0 ? spec.arch * flex : 2 * flex;

  const hr = { x: H.x + 3, y: H.y + 3 }, sr = { x: S.x - 4, y: S.y + 7 };
  let paws;
  if (air) {
    const rise = smooth(clamp(((o.vy ?? 0) + 500) / 1100));
    paws = {
      nh: { x: lerp(22, -46, rise), y: lerp(-22, -16, rise), fold: 0.75 },
      fh: { x: lerp(8, -54, rise), y: lerp(-16, -24, rise), fold: 0.75 },
      nf: { x: lerp(48, 34, rise), y: lerp(-10, -34, rise), fold: lerp(0.05, 0.85, rise) },
      ff: { x: lerp(38, 22, rise), y: lerp(-16, -28, rise), fold: lerp(0.15, 0.9, rise) },
    };
  } else if (crouch) {
    paws = {
      nh: { x: 30, y: 0, fold: 0.5 }, fh: { x: 12, y: 0, fold: 0.5 },
      nf: { x: 54, y: 0, fold: 0 }, ff: { x: 38, y: 0, fold: 0 },
    };
  } else {
    paws = {
      nh: pawCycle(spec.hind, u, 0), fh: pawCycle(spec.hind, u, 0.09),
      nf: pawCycle(spec.fore, u, 0.46), ff: pawCycle(spec.fore, u, 0.56),
    };
  }

  c.save();
  c.translate(o.x, o.ground);
  c.scale(o.scale ?? 1, o.scale ?? 1);
  if (o.tilt) c.rotate(o.tilt);

  if (o.shadow !== false) oval(c, mid, 3, 92, 7, 0, 'rgba(40,15,0,0.25)');

  drawLeg(c, P, spec.hind, legJoints(spec.hind, { x: hr.x + 8, y: hr.y - 2 }, paws.fh, true), true, true, species);
  drawLeg(c, P, spec.fore, legJoints(spec.fore, { x: sr.x + 9, y: sr.y - 2 }, paws.ff, false), false, true, species);
  drawTail(c, P, spec, species, H, u, t);

  const body = bodyShape(spec, S, H, arch);
  c.strokeStyle = P.line; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke(body.path);
  paintBody(c, P, spec, species, S, H, arch, body);

  // near legs, then blend the top of each into the body so they read as shoulder and haunch
  for (const [limb, root, paw, isHind] of [[spec.hind, hr, paws.nh, true], [spec.fore, sr, paws.nf, false]]) {
    const leg = legJoints(limb, root, paw, isHind);
    drawLeg(c, P, limb, leg, isHind, false, species);
    const blend = shape().circle(leg.root.x - 1, leg.root.y - 5, limb.r[0] * 1.05);
    inside(c, body, () => inside(c, blend, () => paintBody(c, P, spec, species, S, H, arch, body)));
    line(c, P.line, 1.3, leg.root.x - limb.r[0] * 0.85, leg.root.y - 2, leg.root.x - limb.r[0] * 0.55, leg.root.y + limb.r[0] * 0.9, leg.knee.x - limb.r[1] * 0.8, leg.knee.y + 1);
  }

  // the head stays level while the body pumps, as a real cat's does
  const headAt = { x: S.x + 22, y: lerp(spec.shoulder.y + crouch, S.y, 0.4) - 20 };
  drawHead(c, P, species, headAt, spec.head, o.open ?? 0, t, -0.03 + pitch * 0.4);
  c.restore();
}
