// Shared maths. Functions starting with "d" are deterministic across browsers
// (only + - * / and sqrt), so the simulation and map generator may use them.
export const PI = 3.141592653589793, TAU = 6.283185307179586;
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const sat = x => x < 0 ? 0 : x > 1 ? 1 : x;
export const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export function dsin(x) {
  x = x - Math.floor(x / TAU + 0.5) * TAU;            // -pi..pi
  if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x;
  const y = x * x;
  return x * (1 + y * (-0.16666666666 + y * (0.0083333333 + y * (-0.000198412698 + y * (2.7557319e-6 - y * 2.5052108e-8)))));
}
export const dcos = x => dsin(x + PI / 2);
export function datan2(y, x) {
  const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y;
  if (ax === 0 && ay === 0) return 0;
  const inv = ay > ax, a = inv ? ax / ay : ay / ax, s = a * a;
  let r = a * (0.99997726 + s * (-0.33262347 + s * (0.19354346 + s * (-0.11643287 + s * (0.05265332 - s * 0.01172120)))));
  if (inv) r = PI / 2 - r;
  if (x < 0) r = PI - r;
  return y < 0 ? -r : r;
}
export const wrapPi = a => a - Math.floor(a / TAU + 0.5) * TAU;
export const angTo = (a, b, max) => { const d = wrapPi(b - a); return wrapPi(a + (d > max ? max : d < -max ? -max : d)); };

// Seeded random stream (mulberry32). State is a plain integer so it can be saved.
export class Rng {
  constructor(seed) { this.s = seed >>> 0; }
  next() { let t = this.s = (this.s + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  range(a, b) { return a + (b - a) * this.next(); }
  int(n) { return Math.floor(this.next() * n); }
  pick(a) { return a[this.int(a.length)]; }
  sign() { return this.next() < 0.5 ? -1 : 1; }
}
export const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

// Value/gradient noise, deterministic.
export class Noise {
  constructor(seed) {
    const r = new Rng(seed); this.p = new Uint8Array(512); const a = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { const j = r.int(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; }
    for (let i = 0; i < 512; i++) this.p[i] = a[i & 255];
    this.gx = new Float64Array(256); this.gz = new Float64Array(256);
    for (let i = 0; i < 256; i++) { const t = r.next() * TAU; this.gx[i] = dcos(t); this.gz[i] = dsin(t); }
  }
  n2(x, z) {                                            // gradient noise about -0.7..0.7, scaled to -1..1
    const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, X = xi & 255, Z = zi & 255, p = this.p;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const a = p[p[X] + Z], b = p[p[X + 1] + Z], c = p[p[X] + Z + 1], d = p[p[X + 1] + Z + 1], gx = this.gx, gz = this.gz;
    const n00 = gx[a] * fx + gz[a] * fz, n10 = gx[b] * (fx - 1) + gz[b] * fz, n01 = gx[c] * fx + gz[c] * (fz - 1), n11 = gx[d] * (fx - 1) + gz[d] * (fz - 1);
    const p0 = n00 + (n10 - n00) * u, p1 = n01 + (n11 - n01) * u; return (p0 + (p1 - p0) * v) * 1.45;
  }
  fbm(x, z, o = 5, g = 0.5, l = 2.03) { let s = 0, a = 1, t = 0; for (let i = 0; i < o; i++) { s += a * this.n2(x, z); t += a; a *= g; x = x * l + 17.13; z = z * l - 9.71; } return s / t; }
  ridge(x, z, o = 5, g = 0.5, l = 2.07) { let s = 0, a = 1, t = 0, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(this.n2(x, z)); n *= n; s += a * n * w; t += a; w = sat(n * 1.6); a *= g; x = x * l + 31.7; z = z * l + 11.3; } return s / t; }
}

// ---- vectors / quaternions / matrices (plain arrays) ----
export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]), norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
};
export const quat = {
  id: () => [0, 0, 0, 1],
  axis: (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; },
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  conj: q => [-q[0], -q[1], -q[2], q[3]],
  rot: (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; },
  // Euler in Y (yaw) then X (pitch) then Z (roll)
  ypr: (y, p, r) => quat.mul(quat.mul(quat.axis(0, 1, 0, y), quat.axis(1, 0, 0, p)), quat.axis(0, 0, 1, r)),
  norm: q => { const l = Math.hypot(...q) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; },
  slerp: (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; } let u = 1 - t, v = t * s; if (d < 0.9995) { const o = Math.acos(d), so = Math.sin(o); u = Math.sin(u * o) / so; v = Math.sin(t * o) / so * s; } return quat.norm([a[0] * u + b[0] * v, a[1] * u + b[1] * v, a[2] * u + b[2] * v, a[3] * u + b[3] * v]); },
  // rotation whose local X,Y,Z axes are the given orthonormal vectors
  basis: (x, y, z) => {
    const m00 = x[0], m10 = x[1], m20 = x[2], m01 = y[0], m11 = y[1], m21 = y[2], m02 = z[0], m12 = z[1], m22 = z[2], t = m00 + m11 + m22; let s;
    if (t > 0) { s = Math.sqrt(t + 1) * 2; return [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
    if (m00 > m11 && m00 > m22) { s = Math.sqrt(1 + m00 - m11 - m22) * 2; return [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
    if (m11 > m22) { s = Math.sqrt(1 + m11 - m00 - m22) * 2; return [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
    s = Math.sqrt(1 + m22 - m00 - m11) * 2; return [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s];
  },
  // look along dir (local axis +Y maps to dir when aim='y', +Z when 'z'), hint = preferred secondary axis
  aimY: (dir, fwd) => { const y = v3.norm(dir); let x = v3.cross(y, fwd); if (v3.len(x) < 1e-5) x = v3.cross(y, [1, 0, 0.01]); x = v3.norm(x); return quat.basis(x, y, v3.cross(x, y)); },
  aimZ: (dir, up) => { const z = v3.norm(dir); let x = v3.cross(up, z); if (v3.len(x) < 1e-5) x = v3.cross([1, 0, 0.01], z); x = v3.norm(x); return quat.basis(x, v3.cross(z, x), z); },
};
export const m4 = {
  id: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  mul: (a, b, o = new Float32Array(16)) => { for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  persp: (fovy, asp, n, f) => { const t = 1 / Math.tan(fovy / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); },
  ortho: (l, r, b, t, n, f) => new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]),
  look: (e, c, u) => { const z = v3.norm(v3.sub(e, c)), x = v3.norm(v3.cross(u, z)), y = v3.cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -v3.dot(x, e), -v3.dot(y, e), -v3.dot(z, e), 1]); },
  inv: a => {
    const o = new Float32Array(16), b = []; for (let i = 0; i < 16; i++) b[i] = a[i];
    const s0 = b[0] * b[5] - b[4] * b[1], s1 = b[0] * b[6] - b[4] * b[2], s2 = b[0] * b[7] - b[4] * b[3], s3 = b[1] * b[6] - b[5] * b[2], s4 = b[1] * b[7] - b[5] * b[3], s5 = b[2] * b[7] - b[6] * b[3];
    const c5 = b[10] * b[15] - b[14] * b[11], c4 = b[9] * b[15] - b[13] * b[11], c3 = b[9] * b[14] - b[13] * b[10], c2 = b[8] * b[15] - b[12] * b[11], c1 = b[8] * b[14] - b[12] * b[10], c0 = b[8] * b[13] - b[12] * b[9];
    const d = 1 / (s0 * c5 - s1 * c4 + s2 * c3 + s3 * c2 - s4 * c1 + s5 * c0);
    o[0] = (b[5] * c5 - b[6] * c4 + b[7] * c3) * d; o[1] = (-b[1] * c5 + b[2] * c4 - b[3] * c3) * d; o[2] = (b[13] * s5 - b[14] * s4 + b[15] * s3) * d; o[3] = (-b[9] * s5 + b[10] * s4 - b[11] * s3) * d;
    o[4] = (-b[4] * c5 + b[6] * c2 - b[7] * c1) * d; o[5] = (b[0] * c5 - b[2] * c2 + b[3] * c1) * d; o[6] = (-b[12] * s5 + b[14] * s2 - b[15] * s1) * d; o[7] = (b[8] * s5 - b[10] * s2 + b[11] * s1) * d;
    o[8] = (b[4] * c4 - b[5] * c2 + b[7] * c0) * d; o[9] = (-b[0] * c4 + b[1] * c2 - b[3] * c0) * d; o[10] = (b[12] * s4 - b[13] * s2 + b[15] * s0) * d; o[11] = (-b[8] * s4 + b[9] * s2 - b[11] * s0) * d;
    o[12] = (-b[4] * c3 + b[5] * c1 - b[6] * c0) * d; o[13] = (b[0] * c3 - b[1] * c1 + b[2] * c0) * d; o[14] = (-b[12] * s3 + b[13] * s1 - b[14] * s0) * d; o[15] = (b[8] * s3 - b[9] * s1 + b[10] * s0) * d; return o;
  },
  xf: (m, v) => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14], m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15]],
  planes: m => { const p = []; for (let i = 0; i < 3; i++) for (const s of [1, -1]) { const a = [m[3] + s * m[i], m[7] + s * m[4 + i], m[11] + s * m[8 + i], m[15] + s * m[12 + i]], l = Math.hypot(a[0], a[1], a[2]); p.push([a[0] / l, a[1] / l, a[2] / l, a[3] / l]); } return p; },
};
export const sphereIn = (pl, x, y, z, r) => { for (const p of pl) if (p[0] * x + p[1] * y + p[2] * z + p[3] < -r) return false; return true; };
