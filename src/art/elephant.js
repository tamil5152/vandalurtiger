// The decorated temple elephant: a heavy four-beat amble, swinging trunk, flapping ears.
import { TAU, shape, paint, inside, vertical, line, dot, oval, glowSpot, ik2, lerp, smooth, wrap } from './shapes.js';

const SKIN = '#8b8580', FAR = '#625d59', LINE = '#2e2925', DUTY = 0.6;

function footCycle(u, land) {
  const v = wrap(u - land);
  if (v < DUTY) return { x: lerp(34, -34, v / DUTY), y: 0, w: 0 };
  const w = (v - DUTY) / (1 - DUTY);
  return { x: lerp(-34, 34, smooth(w)), y: -18 * Math.sin(Math.PI * w), w: Math.sin(Math.PI * w) };
}

function leg(c, root, foot, far, hind) {
  const j = ik2(root.x, root.y, root.x + foot.x, foot.y - 9, 48, 46, hind ? -1 : 1);
  const knee = { x: j.kx, y: j.ky }, ankle = { x: j.fx, y: j.fy };
  const s = shape().chain([[root.x, root.y, hind ? 27 : 23], [knee.x, knee.y, 16], [ankle.x, ankle.y, 13.5]])
    .blob([[ankle.x - 15, ankle.y - 2], [ankle.x + 14, ankle.y - 2], [ankle.x + 19 - foot.w * 5, ankle.y + 9, 1], [ankle.x - 17 - foot.w * 3, ankle.y + 9, 1]]);
  paint(c, s, far ? FAR : SKIN, LINE);
  inside(c, s, () => {
    for (let i = -1; i <= 1; i++) line(c, 'rgba(45,38,33,0.45)', 1.3, knee.x - 16, knee.y + i * 6, knee.x, knee.y + 5 + i * 6, knee.x + 16, knee.y + i * 6 - 2);
    line(c, 'rgba(40,32,28,0.25)', 11, root.x - 18, root.y + 6, knee.x - 15, knee.y, ankle.x - 12, ankle.y + 8);
  });
  for (let i = 0; i < 3; i++) oval(c, ankle.x + 4 + i * 6.2, ankle.y + 6.4, 3, 3.4, 0, far ? '#a9a294' : '#e6decb');
  return s;
}

/** o: { x, ground, u (stride phase 0..1), open (trunk raised 0..1) } */
export function drawElephant(c, o) {
  const { open } = o;
  const u = wrap(o.u);
  const a = TAU * u; // every swing below completes with the stride, so the cycle loops
  const bob = Math.sin(TAU * 2 * u) * 2.4;
  c.save();
  c.translate(o.x, o.ground);
  oval(c, -118, 4, 158, 11, 0, 'rgba(40,20,0,0.28)');

  const hip = { x: -188, y: -96 + bob }, shoulder = { x: -66, y: -98 + bob };
  // footfall order: near hind, near front, far hind, far front
  leg(c, { x: hip.x + 22, y: hip.y }, footCycle(u, 0.5), true, true);
  leg(c, { x: shoulder.x + 22, y: shoulder.y }, footCycle(u, 0.75), true, false);

  // tail
  const tail = Math.sin(a) * 7;
  const tailShape = shape().chain([[-224, -142 + bob, 5.5], [-236 - tail * 0.5, -112 + bob, 3], [-238 - tail, -82, 2.4]]);
  paint(c, tailShape, FAR, LINE);
  paint(c, shape().blob([[-240 - tail, -88], [-232 - tail * 1.2, -68], [-240 - tail * 1.4, -60, 1], [-247 - tail * 1.1, -72]]), '#241f1c', null);

  const body = shape().blob([
    [-42, -170 + bob], [-82, -186 + bob], [-124, -178 + bob], [-176, -180 + bob], [-214, -160 + bob], [-229, -122 + bob],
    [-216, -86 + bob], [-178, -70 + bob], [-130, -62 + bob], [-86, -64 + bob], [-48, -72 + bob], [-26, -108 + bob], [-24, -148 + bob],
  ]);
  paint(c, body, vertical(c, -188, -60, '#a19b95', '#847e79', '#635e5a'), LINE);
  inside(c, body, () => {
    glowSpot(c, -96, -150 + bob, 70, 'rgba(255,245,230,0.22)');
    glowSpot(c, -188, -132 + bob, 52, 'rgba(255,245,230,0.18)');
    line(c, 'rgba(40,33,28,0.3)', 7, -170, -162 + bob, -142, -110 + bob, -164, -66 + bob);
    for (let i = 0; i < 12; i++) line(c, 'rgba(45,38,33,0.28)', 1.2, -52 - i * 14, -104 + (i % 3) * 9 + bob, -60 - i * 14, -90 + (i % 4) * 5 + bob, -54 - i * 14, -68 + bob);
  });

  // caparison: red cloth with gold border and tassels
  const sway = Math.sin(a * 2) * 2;
  const cloth = shape().blob([[-76, -184 + bob, 1], [-124, -178 + bob], [-172, -181 + bob, 1], [-180 + sway, -112 + bob, 1], [-128 + sway, -104 + bob], [-72 + sway, -114 + bob, 1]]);
  paint(c, cloth, vertical(c, -184, -104, '#d3222a', '#8f0f15'), LINE, 1.3);
  inside(c, cloth, () => {
    line(c, '#f4c542', 9, -181 + sway, -114 + bob, -128 + sway, -104 + bob, -70 + sway, -116 + bob);
    line(c, '#f4c542', 4, -76, -181 + bob, -124, -173 + bob, -173, -178 + bob);
    for (let i = 0; i < 3; i++) {
      const x = -152 + i * 28, y = -143 + bob;
      paint(c, shape().blob([[x, y - 11, 1], [x + 9, y, 1], [x, y + 11, 1], [x - 9, y, 1]]), '#f4c542', '#7a5410', 1);
      dot(c, x, y, 3, '#1f7a54');
    }
  });
  for (let i = 0; i < 7; i++) {
    const x = -174 + i * 16.5 + sway, y = -107 + bob + Math.sin((i / 6) * Math.PI) * 6 - (i > 4 ? (i - 4) * 3 : 0);
    line(c, '#f4c542', 1.6, x, y, x + sway * 0.5, y + 8);
    dot(c, x + sway * 0.5, y + 10, 3, '#f4c542');
  }

  leg(c, hip, footCycle(u, 0), false, true);
  leg(c, shoulder, footCycle(u, 0.25), false, false);
  inside(c, body, () => { glowSpot(c, shoulder.x, shoulder.y - 12, 30, 'rgba(132,126,121,1)'); glowSpot(c, hip.x, hip.y - 12, 34, 'rgba(132,126,121,1)'); });

  // ---- head ----
  const hb = bob * 0.6 + Math.sin(TAU * u) * 2;
  const head = shape().blob([
    [-52, -140 + hb], [-48, -176 + hb], [-26, -196 + hb], [-4, -188 + hb], [8, -196 + hb], [24, -180 + hb],
    [28, -156 + hb], [24, -130 + hb], [12, -108 + hb], [-12, -100 + hb], [-38, -110 + hb],
  ]);
  paint(c, head, vertical(c, -196, -100, '#a8a29c', '#8b8580', '#6b6662'), LINE);
  inside(c, head, () => {
    glowSpot(c, 6, -176 + hb, 30, 'rgba(255,245,230,0.25)');
    for (let i = 0; i < 4; i++) line(c, 'rgba(45,38,33,0.3)', 1.2, -6 + i * 8, -146 + hb, 0 + i * 8, -134 + hb, -8 + i * 9, -122 + hb);
  });

  // trunk: hangs and swings, rises to trumpet when the runner is near
  const N = 11;
  let x = 14, y = -136 + hb;
  let angle = 1.42 - open * 2.1 + Math.sin(a) * 0.14 * (1 - open);
  const curl = -0.015 + open * 0.13 + Math.sin(a + 1.3) * 0.025;
  const pts = [[x, y, 19]];
  for (let i = 1; i <= N; i++) {
    x += Math.cos(angle) * 11; y += Math.sin(angle) * 11;
    angle += curl + (i > 7 ? -0.2 * (1 - open) : 0); // the tip curls forward
    pts.push([x, y, lerp(17, 4.6, i / N)]);
  }
  const trunk = shape().chain(pts);
  paint(c, trunk, SKIN, LINE);
  inside(c, trunk, () => {
    for (let i = 2; i < N; i++) {
      const [px, py, r] = pts[i], [qx, qy] = pts[i - 1];
      const a = Math.atan2(py - qy, px - qx) + Math.PI / 2;
      line(c, 'rgba(45,38,33,0.4)', 1.2, px - Math.cos(a) * r, py - Math.sin(a) * r, px + (qx - px) * -0.3, py + (qy - py) * -0.3, px + Math.cos(a) * r, py + Math.sin(a) * r);
    }
  });
  dot(c, pts[N][0], pts[N][1], 2.6, '#3a332f');
  if (open > 0.3) oval(c, 8, -106 + hb, 9, 3 + open * 4, 0.2, '#8f3440');

  // tusk
  const tusk = shape().blob([[2, -118 + hb], [14, -106 + hb], [30, -102 + hb], [44, -112 + hb], [50, -126 + hb, 1], [36, -114 + hb], [24, -114 + hb], [14, -122 + hb]]);
  paint(c, tusk, vertical(c, -128, -100, '#fffaf0', '#ddd0ac'), LINE, 1.2);
  paint(c, shape().capsule(4, -119 + hb, 4, 9, -114 + hb, 4), '#f4c542', '#7a5410', 1);

  // eye
  oval(c, 6, -150 + hb, 5.4, 4.2, 0.1, '#efe6da');
  dot(c, 7.6, -150 + hb, 3, '#2a170c');
  dot(c, 8.8, -151.4 + hb, 1, '#fff');
  line(c, LINE, 2, -2, -153 + hb, 6, -158 + hb, 14, -152 - (open > 0.2 ? -2 : 0) + hb);

  // nettipattam: the golden forehead ornament
  const plate = shape().blob([[-6, -190 + hb, 1], [14, -188 + hb], [25, -172 + hb], [29, -154 + hb], [24, -140 + hb, 1], [18, -158 + hb], [10, -170 + hb], [-2, -178 + hb]]);
  paint(c, plate, vertical(c, -190, -140, '#ffe08a', '#d79a1c'), '#7a5410', 1.3);
  for (const [gx, gy, col] of [[2, -184, '#c62828'], [13, -179, '#1f7a54'], [20, -167, '#c62828'], [24, -153, '#1f7a54'], [24, -143, '#c62828']]) dot(c, gx, gy + hb, 2.6, col);

  // ear
  const flap = 0.84 + 0.16 * Math.sin(a + 1);
  c.save();
  c.translate(-28, -158 + hb);
  c.scale(flap, 1);
  const ear = shape().blob([[4, -28], [-22, -38], [-52, -22], [-56, 10], [-40, 40], [-18, 56, 1], [-6, 34], [8, 18]]);
  paint(c, ear, vertical(c, -38, 56, '#98928c', '#6f6a66'), LINE);
  inside(c, ear, () => {
    glowSpot(c, -30, 6, 34, 'rgba(214,150,150,0.45)');
    for (let i = 0; i < 3; i++) line(c, 'rgba(45,38,33,0.35)', 1.2, 0, -10 + i * 10, -26, -16 + i * 14, -44, -6 + i * 18);
    for (const [px, py] of [[-44, -12], [-48, -2], [-40, -20]]) dot(c, px, py, 2.2, 'rgba(225,170,160,0.8)');
  });
  c.restore();

  // bell on a cord
  const sw = Math.sin(TAU * 2 * u + 0.5) * 5;
  line(c, '#5a3612', 3, -44, -118 + hb, -54 + sw, -98, -46 + sw, -88);
  paint(c, shape().blob([[-55 + sw, -74, 1], [-52 + sw, -86], [-46 + sw, -92], [-40 + sw, -86], [-37 + sw, -74, 1]]), '#f4c542', '#7a5410', 1.2);
  dot(c, -46 + sw, -72, 2.6, '#5a3a0e');
  c.restore();
}
