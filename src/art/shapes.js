// Vector drawing toolkit for the characters. A "Shape" is the union of tapered limb pieces and smooth blobs.
// Painting a shape strokes first and fills second, so overlapping pieces merge into one clean silhouette
// with a single outline (no visible seams at knees and elbows).

export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { const x = clamp(t); return x * x * (3 - 2 * x); };
export const wrap = (u) => ((u % 1) + 1) % 1;
export const mix = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });

export class Shape {
  constructor() { this.path = new Path2D(); }

  circle(x, y, r) {
    this.path.moveTo(x + r, y);
    this.path.arc(x, y, r, 0, TAU, true);
    this.path.closePath();
    return this;
  }

  /** Tapered capsule between two circles, using their true tangent lines. */
  capsule(x1, y1, r1, x2, y2, r2) {
    const d = Math.hypot(x2 - x1, y2 - y1);
    if (d <= Math.abs(r1 - r2) + 0.01) return r1 > r2 ? this.circle(x1, y1, r1) : this.circle(x2, y2, r2);
    const a = Math.atan2(y2 - y1, x2 - x1);
    const th = Math.acos(clamp((r1 - r2) / d, -1, 1));
    const p = this.path;
    p.moveTo(x1 + r1 * Math.cos(a + th), y1 + r1 * Math.sin(a + th));
    p.lineTo(x2 + r2 * Math.cos(a + th), y2 + r2 * Math.sin(a + th));
    p.arc(x2, y2, r2, a + th, a - th, true);
    p.lineTo(x1 + r1 * Math.cos(a - th), y1 + r1 * Math.sin(a - th));
    p.arc(x1, y1, r1, a - th, a + th - TAU, true);
    p.closePath();
    return this;
  }

  /** A limb: capsules through joints given as [x, y, radius]. */
  chain(joints) {
    for (let i = 0; i < joints.length - 1; i++) this.capsule(...joints[i], ...joints[i + 1]);
    return this;
  }

  /** Smooth closed outline through points [x, y] (add a third value 1 for a sharp corner). */
  blob(points) {
    let area = 0;
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      area += a[0] * b[1] - b[0] * a[1];
    }
    const pts = area > 0 ? [...points].reverse() : points; // same winding as the capsules, so unions stay solid
    const n = pts.length;
    const p = this.path;
    p.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      const k1 = p1[2] ? 0 : 1 / 6, k2 = p2[2] ? 0 : 1 / 6;
      p.bezierCurveTo(
        p1[0] + (p2[0] - p0[0]) * k1, p1[1] + (p2[1] - p0[1]) * k1,
        p2[0] - (p3[0] - p1[0]) * k2, p2[1] - (p3[1] - p1[1]) * k2,
        p2[0], p2[1],
      );
    }
    p.closePath();
    return this;
  }
}

export const shape = () => new Shape();

/** Outline + fill. `line` = outline colour, `w` = visible outline thickness. */
export function paint(c, s, fill, line = '#24140a', w = 1.5) {
  c.lineJoin = 'round';
  c.lineCap = 'round';
  if (line) { c.strokeStyle = line; c.lineWidth = w * 2; c.stroke(s.path); }
  c.fillStyle = fill;
  c.fill(s.path);
}

/** Draw extra detail (shading, stripes, checks) clipped to a shape. */
export function inside(c, s, fn) {
  c.save();
  c.clip(s.path);
  fn();
  c.restore();
}

export function vertical(c, y0, y1, ...stops) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  stops.forEach((col, i) => g.addColorStop(i / (stops.length - 1), col));
  return g;
}

/** A filled soft-edged patch (used for muscle shading and highlights). */
export function glowSpot(c, x, y, r, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

export function line(c, color, width, ...cmds) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(cmds[0], cmds[1]);
  if (cmds.length === 4) c.lineTo(cmds[2], cmds[3]);
  else c.quadraticCurveTo(cmds[2], cmds[3], cmds[4], cmds[5]);
  c.stroke();
}

export function dot(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}

export function oval(c, x, y, rx, ry, rot, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  c.fill();
}

/** Two-bone IK: returns the joint (knee/elbow) and the reachable end point. dir = +1/-1 picks the bend side. */
export function ik2(hx, hy, fx, fy, l1, l2, dir) {
  let dx = fx - hx, dy = fy - hy;
  let d = Math.hypot(dx, dy) || 0.001;
  const max = l1 + l2 - 0.01;
  const min = Math.abs(l1 - l2) + 0.5;
  const want = clamp(d, min, max);
  dx *= want / d; dy *= want / d; d = want;
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const mx = hx + (dx * a) / d, my = hy + (dy * a) / d;
  return { kx: mx + (-dy / d) * h * dir, ky: my + (dx / d) * h * dir, fx: hx + dx, fy: hy + dy };
}

/** Periodic Catmull-Rom through keyframes [[u, v1, v2, ...]], u in [0, 1). Used for the gait poses. */
export function keyframes(keys, u) {
  const n = keys.length;
  const x = wrap(u);
  let i = n - 1;
  for (let k = 0; k < n; k++) if (keys[k][0] <= x) i = k;
  const k0 = keys[(i - 1 + n) % n], k1 = keys[i], k2 = keys[(i + 1) % n], k3 = keys[(i + 2) % n];
  const t1 = k1[0];
  const t2 = k2[0] <= t1 ? k2[0] + 1 : k2[0];
  const t = ((x < t1 ? x + 1 : x) - t1) / (t2 - t1);
  return k1.slice(1).map((v1, j) => {
    const p0 = k0[j + 1], p2 = k2[j + 1], p3 = k3[j + 1];
    return 0.5 * (2 * v1 + (p2 - p0) * t + (2 * p0 - 5 * v1 + 4 * p2 - p3) * t * t + (3 * v1 - p0 - 3 * p2 + p3) * t * t * t);
  });
}
