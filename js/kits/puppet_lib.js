// Small tools shared by the puppet, eclipse, orrery and tribunal kits: wraps, faces, gears, coils, ruffs, spoked wheels.
import { MAT as M, FLAG, arc2, star } from '../mesh.js';
import { HB, dims } from '../rig.js';
import { VB } from '../rig2.js';
import { PI, TAU, lerp, clamp } from '../math.js';
import * as P from '../parts.js';
const { sin, cos, max, min, abs, pow, exp, sqrt } = Math;
export const S = [1, -1];
export const hs = D => ({ h: D.chest / D.k, w: D.shW / D.k, au: D.armU / D.k, al: D.armL / D.k, lu: D.legU / D.k, ll: D.legL / D.k, hip: D.hipW / D.k, wa: D.waist / D.k });
export const fz = (b, fn) => { b.push(); b.rot(0, PI / 2, 0); fn(); b.pop(); };                 // inside fn local +Y points along +Z
export const fx = (b, s, fn) => { b.push(); b.rot(0, 0, -s * PI / 2); fn(); b.pop(); };           // inside fn local +Y points along s*X
export const cape = (b, D, m, o) => { b.push(); b.move(0, 0, -.038); P.cape(b, D, m, o); b.pop(); };   // hung clear of belts and packs
export const pts = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n, i));
// curved sheet round the Y axis from y0 (radius r0) to y1 (r1), centred on angle a (0 = front). f adds radius, g adds height
export function wrap(b, o) {
  const up = o.y1 > o.y0 ? -1 : 1, { a = 0, arc = PI, sx = 1, sz = 1, p = 1, ox = 0, oz = 0 } = o;
  b.shell((u, v) => { const U = up > 0 ? u : 1 - u, A = a + (.5 - u) * arc * up, r = lerp(o.r0, o.r1, pow(v, p)) + (o.f ? o.f(U, v) : 0), k = o.nar ? lerp(1, o.nar, v) : 1, B = a + (A - a) * k; return [sin(B) * r * sx + ox * v, lerp(o.y0, o.y1, v) + (o.g ? o.g(U, v) : 0), cos(B) * r * sz + oz * v]; }, o.nu ?? 12, o.nv ?? 6, o.th ?? .012, o.flex ? { flex: (u, v) => pow(v, 1.3) * o.flex, two: true } : { one: o.one });
}
export const band = (b, y, r, h, t, m, o = {}) => { if (m !== undefined) b.mat(m); b.tr(0, y, 0, 0, 0, 0, () => b.lathe([[r - .002, -h / 2], [r + t, -h / 2 + t * .35, .15], [r + t, h / 2 - t * .35, .15], [r - .002, h / 2]], o.seg ?? 16, { sx: o.sx ?? 1, sz: o.sz ?? 1, crease: 40, keep: true })); };
// flat ring (washer) round Y
export const washer = (b, r0, r1, t, seg = 24, o = {}) => b.lathe([[r0, -t / 2], [r1, -t / 2], [r1, t / 2], [r0, t / 2], [r0, -t / 2]], seg, { crease: 30, keep: true, ...o });
export const gearP = (n, R, d) => { const p = [], w = TAU / n; for (let i = 0; i < n; i++) for (const [f, r] of [[-.32, R - d], [-.17, R], [.17, R], [.32, R - d]]) p.push([cos((i + f) * w) * r, sin((i + f) * w) * r]); return p; };
// gear lying in XY, facing +Z
export function gear(b, n, R, th, o = {}) {
  const d = o.d ?? R * .16, m = o.m ?? M.PRIMARY; if (b.q > 1) { b.mat(m); b.push(); b.rot(0, PI / 2, 0); b.move(0, -th / 2, 0); b.cyl(R - d / 2, R - d / 2, th, 10); b.pop(); return; }
  b.mat(m); if (o.open) { fz(b, () => washer(b, R * .74, R - d * .9, th, 26)); const N = b.q ? n >> 1 : n; for (let i = 0; i < N; i++) { const a = i / N * TAU; b.tr(sin(a) * (R - d * .5), cos(a) * (R - d * .5), 0, 0, 0, -a, () => b.box(TAU * R / N * .5, d, th * .9, d * .12, { tx: .65 })); } for (let i = 0; i < (o.sp ?? 5); i++) { const a = i / (o.sp ?? 5) * TAU + (o.rot || 0); b.tr(sin(a) * R * .42, cos(a) * R * .42, 0, 0, 0, -a, () => b.box(R * .1, R * .74, th * .7, R * .02, { tx: 1.5, bx: 1.5 })); } }
  else { b.extrude(gearP(n, R, d), th, min(th * .25, d * .2)); b.det(0, () => { b.mat(o.m2 ?? M.DARK); const k = o.sp ?? 5; for (let i = 0; i < k; i++) { const a = (i + .5) / k * TAU; b.tr(sin(a) * R * .52, cos(a) * R * .52, 0, 0, 0, 0, () => fz(b, () => { b.move(0, -th * .54, 0); b.cyl(R * .17, R * .17, th * 1.08, 10); })); } }); }
  b.mat(o.hub ?? M.TRIM); fz(b, () => { b.move(0, -th * .8, 0); b.cyl(R * .2, R * .2, th * 1.6, 12, th * .2); });
}
// solid cores for the far versions only, so thin limbs survive the automatic vertex merging
export function core(b, D, f, m) { if (b.q < 3) return; const { lu, ll, au, h, w, wa } = hs(D); b.bone(HB.PELVIS); b.mat(m[0]); b.box(.27 * f, .2, .2 * f, 0); b.bone(HB.SPINE); b.tr(0, wa * .5, 0, 0, 0, 0, () => b.box(.22 * f, wa * 1.3, .17 * f, 0)); b.bone(HB.CHEST); b.mat(m[1]); b.tr(0, h * .5, 0, 0, 0, 0, () => b.box(w * 1.35, h * .9, .19 * f, 0)); for (const s of S) { const B = P.sideBones(s); b.bone(B.th); b.mat(m[2]); b.tr(0, -lu / 2, 0, 0, 0, 0, () => b.box(.15 * f, lu, .15 * f, 0)); b.bone(B.sh); b.mat(m[3]); b.tr(0, -ll / 2, 0, 0, 0, 0, () => b.box(.115 * f, ll, .115 * f, 0)); b.bone(B.ua); b.mat(m[4] ?? m[1]); b.tr(0, -au / 2, 0, 0, 0, 0, () => b.box(.12 * f, au, .12 * f, 0)); } if (m[5] !== undefined) { b.bone(HB.HEAD); b.mat(m[5]); b.tr(0, .1, 0, 0, 0, 0, () => b.box(.165, .2, .175, 0)); } }
// Middle versions: skip parts too small to see at that distance and drop hidden bevels. H = height of the unit in metres.
export function slim(b, H) {
  if (b.q !== 1 && b.q !== 2) return; const T = H * (b.q === 1 ? .021 : .045), T2 = H * .11, pr = Object.getPrototypeOf(b);
  for (const n of ['box', 'lathe', 'torus', 'tube', 'extrude', 'shell']) b[n] = function (...a) {
    if (n === 'box' && Math.max(a[0], a[1], a[2]) * this.s < T2) a[3] = 0; if (n === 'extrude' && a[2]) { let m = 0; for (const p of a[0]) m = Math.max(m, abs(p[0]), abs(p[1])); if (m * this.s * 2 < T2) a[2] = 0; } if (n === 'tube' && this.q === 1 && typeof a[1] === 'number' && a[1] * this.s < H * .006) { a[2] = 4; a[3] = false; }
    const v = this.pos.length, i = this.idx.length; pr[n].apply(this, a); const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (let k = v; k < this.pos.length; k += 3) for (let j = 0; j < 3; j++) { const x = this.pos[k + j]; if (x < lo[j]) lo[j] = x; if (x > hi[j]) hi[j] = x; } if (Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) < T) { this.pos.length = v; this.nrm.length = v; this.at.length = v / 3 * 10; this.idx.length = i; } return this;
  };
  if (b.q === 1) b.segs = function (n) { return Math.max(5, Math.round(n * .52)); };
}
// finish a host: slimmer middle versions for every role, solid cores for the far ones
export function finish(all, C) { const out = {}; for (const r in all) { const f = all[r]; out[r] = () => { const s = f(), B = s.build; s.build = b => { slim(b, s.D ? 1.85 * s.D.k : r === 'rider' ? 2.4 : 3); B(b); if (C[r]) core(b, s.D, ...C[r]); }; return s; }; } return out; }
// a tube wound round Y
export const helix = (b, r, y0, y1, turns, t, seg = 6, n = 10, r1 = r) => { if (b.q > 1) { b.tr(0, y0, 0, 0, 0, 0, () => b.cyl(r + t * .6, r1 + t * .6, y1 - y0, 8)); return; } const N = Math.round(turns * (b.q === 0 ? n : b.q === 1 ? 7 : 5)); b.tube(pts(N, u => [sin(u * turns * TAU) * lerp(r, r1, u), lerp(y0, y1, u), cos(u * turns * TAU) * lerp(r, r1, u)]), t, seg); };
// stack of ribs up Y: ceramic insulator
export const ribs = (b, r, h, n, o = {}) => { const k = b.q > 1 ? 1 : n, pr = [[0, 0]]; for (let i = 0; i < k; i++) { const y = i / k * h, H = h / k, R = r * lerp(1, o.taper ?? 1, i / max(1, k)); pr.push([R * (o.core ?? .62), y], [R, y + H * .28], [R * .97, y + H * .48], [R * (o.core ?? .62), y + H * .62]); } pr.push([r * (o.taper ?? 1) * (o.core ?? .62), h], [0, h]); b.lathe(pr, o.seg ?? 14, { crease: 60, keep: true, sx: o.sx ?? 1, sz: o.sz ?? 1 }); };
// pleated collar round Y
export const ruff = (b, r0, r1, y, amp, n, o = {}) => { const A = b.q > 1 ? 0 : amp, nu = b.q > 1 ? 24 : n * (b.q ? 6 : 6); b.shell((u, v) => { const a = -u * TAU, r = lerp(r0, r1, v); return [sin(a) * r * (o.sx ?? 1), y + A * sin(u * n * TAU) * pow(v, .6) + (o.dish ?? 0) * v * v, cos(a) * r * (o.sz ?? 1)]; }, nu, 1, o.th ?? .008, { flex: () => .02 }); };
// flat-shaded hull through cross-sections [z, [[x,y],...]] (points counter-clockwise seen from +Z, z increasing)
export function loft(b, secs, o = {}) {
  b.panel(); const n = secs[0][1].length, p = (i, j) => [secs[i][1][j % n][0], secs[i][1][j % n][1], secs[i][0]], face = (...q) => { const [a, c, d] = [q[0], q[1], q[q.length - 1]], e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; let f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...x); if (l < 1e-9) { f = [q[2][0] - a[0], q[2][1] - a[1], q[2][2] - a[2]]; x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; l = Math.hypot(...x); if (l < 1e-9) { const g = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], h = [q[2][0] - c[0], q[2][1] - c[1], q[2][2] - c[2]]; x = [h[1] * g[2] - h[2] * g[1], h[2] * g[0] - h[0] * g[2], h[0] * g[1] - h[1] * g[0]]; l = Math.hypot(...x) || 1; } } const N = x.map(k => k / l), id = q.map(v => b.v(...v, ...N, o.wear ?? 0)); for (let i = 1; i < id.length - 1; i++) b.t(id[0], id[i], id[i + 1]); };
  for (let i = 0; i < secs.length - 1; i++) for (let j = 0; j < n; j++) face(p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j)); if (o.cap !== false) { const e = secs.length - 1; face(...Array.from({ length: n }, (_, j) => p(e, j))); face(...Array.from({ length: n }, (_, j) => p(0, n - 1 - j))); }
}
export const sym = r => [...r, ...[...r].reverse().filter(p => abs(p[0]) > 1e-6).map(p => [-p[0], p[1]])];   // right-hand outline, bottom to top, mirrored to a closed shape
export const line = (b, m, pt, r = .004, lv = 2) => b.det(lv, () => { b.mat(m); b.tube(pt, r, 4); });
// ---------------- sculpted face ----------------
// Porcelain or metal mask on the front of the head bone. o: {m, r, h, d, y, lips, cheek, eye:'almond'|'slit'|'closed'|'round'|null, brow, smile(-1..1), jaw, nose, glow}
export function face(b, o = {}) {
  const { r = .086, h = .118, d = .1, y = .098, nose = 1, smile = .2 } = o, G = (x, t, a, c) => exp(-(x * x / (a * a) + t * t / (c * c))), sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const surf = (a, t, e = 0) => { const ph = t * 1.22, x = sin(a), ax = abs(x), q = .027 * nose * G(x, 0, .1 + .06 * sm(.2 - t), 1) * sm((.42 - t) / .5) * sm((t + .3) / .1) - .013 * G(ax - .37, t - .13, .19, .13) + .008 * G(ax - .36, t - .34, .3, .09) + .005 * G(ax - .55, t + .14, .22, .2) + .007 * G(x, t + .44, .2, .1) - .006 * G(x, t + .43, .24, .025) + .011 * G(x, t + .76, .2, .14) + e; return [x * cos(ph) * (r + q), y + sin(ph) * h, cos(a) * cos(ph) * (d + q)]; };
  b.bone(HB.HEAD); b.push(); b.mat(o.m ?? M.BONE); if (o.skull !== false) b.tr(0, y + .012, -.012, 0, 0, 0, () => b.ball(r * .97, h * .97, d * .98, 18)); if (b.q < 2 || o.skull === false) b.shell((u, v) => surf((u - .5) * (o.arc ?? 2.5), (v - .5) * 1.98), b.q > 1 ? 14 : 24, b.q > 1 ? 14 : 25, .006, { one: !o.two });
  const put = (a, t, e, fn) => { const p = surf(a, t, e); b.tr(p[0], p[1], p[2], a * .9, -t * .9, 0, fn); };
  b.det(2, () => { for (const s of S) { const E = o.eye === undefined ? 'almond' : o.eye; if (E) put(s * .38, .13, .0045, () => { const eg = o.glow ?? M.GLOW; if (E === 'round') { b.mat(M.RUBBER); fz(b, () => b.cyl(.017, .015, .004, 14)); b.mat(eg); b.move(0, 0, .004); fz(b, () => b.cyl(.0075, .006, .003, 10)); } else if (E === 'closed') { b.mat(M.RUBBER); b.tube(pts(6, u => [(u - .5) * .038, -.006 * sin(u * PI), 0]), .0022, 5); } else { const w = E === 'slit' ? .5 : 1; b.mat(M.RUBBER); b.extrude([[-.025, -.001], [-.01, .0115 * w], [.01, .0125 * w], [.027, .006], [.01, -.009 * w], [-.01, -.0085 * w]].map(p => [p[0] * s, p[1]]), .004, .001); b.mat(eg); b.move(0, .001, .002); b.extrude([[-.011, 0], [0, .0045 * w + .001], [.011, .001], [0, -.003 * w - .001]].map(p => [p[0] * s, p[1]]), .003); } }); } });
  b.det(1, () => {
    if (o.brow !== null) { b.mat(o.browM ?? M.RUBBER); for (const s of S) b.tube(pts(6, u => surf(s * lerp(.16, .62, u), .36 + (o.brow ?? .06) * sin(u * PI * .8) + (o.scowl ?? 0) * (u - .4), .002)), t => .0032 * (1.1 - t * .8), 5); }
    if (o.lips !== null) { b.mat(o.lips ?? M.PRIMARY); for (const q of S) b.tube(pts(8, u => { const a = (u - .5) * .62; return surf(a, -.43 + smile * .9 * a * a * 1.2 + q * .034 * cos((u - .5) * PI) - (q > 0 ? .014 * exp(-pow((u - .5) * 14, 2)) : 0), .0015); }), t => .0058 * pow(sin(t * PI * .92 + .12), .7), 6); }
    if (o.cheek) { b.mat(o.cheek); for (const s of S) put(s * .62, -.16, .0006, () => fz(b, () => b.cyl(.015, .013, .002, 14))); }
    if (o.jaw) { b.mat(M.RUBBER); for (const s of S) b.tube([surf(s * .36, -.4, .001), surf(s * .37, -.62, .001), surf(s * .34, -.86, .001)], .002, 4); }
    if (o.tear) { b.mat(o.tear); put(.4, -.1, .001, () => b.extrude([[0, .02], [.007, -.004], [0, -.013], [-.007, -.004]], .003, .001)); }
  });
  b.pop(); return { surf, put };
}
// ---------------- weapons ----------------
export const grip = (b, m = M.LEATHER, o = {}) => { b.mat(m); b.tr(0, -.03, -.012, 0, .22, 0, () => b.box(.032, .12, .046, .01, { bz: 1.15 })); b.det(1, () => { b.mat(o.t ?? M.DARK); b.tr(0, .012, .045, 0, 0, PI / 2, () => b.torus(.024, .004, 12, 5)); }); };
export const fore = (b, m = M.LEATHER, y = 0, z = .29) => { b.mat(m); b.tr(0, y - .01, z, 0, -.12, 0, () => b.box(.032, .11, .036, .01)); };
// lathed tube along +Z at height y from z0; prof [[r,z],..]
export const tubeZ = (b, x, y, z, prof, seg = 14, o = {}) => b.tr(x, y, z, 0, PI / 2, 0, () => b.lathe(prof, seg, { crease: 45, keep: true, ...o }));
export const torZ = (b, x, y, z, R, r, seg = 20, s2 = 6) => b.tr(x, y, z, 0, PI / 2, 0, () => b.torus(R, r, seg, s2));
// spoked wheel on vehicle wheel bone i (spins on X)
export function spokes(b, i, r, w, n, o = {}) {
  b.push(); b.bone(o.bone ?? VB.W + i); b.rot(0, 0, PI / 2); b.mat(o.tyre ?? M.STEEL); washer(b, r * .9, r, w, b.q > 1 ? 24 : 28); b.mat(o.rim ?? M.WOOD); b.det(1, () => washer(b, r * .78, r * .91, w * .8, 28)); b.mat(o.spoke ?? M.WOOD); if (b.q > 1) for (const a of [0, PI / 3, -PI / 3]) b.tr(0, 0, 0, a, 0, 0, () => b.box(r * .09, w * .5, r * 1.6)); const k = b.q > 1 ? 0 : n; for (let j = 0; j < k; j++) { const a = j / k * TAU; b.rod([sin(a) * r * .14, 0, cos(a) * r * .14], [sin(a) * r * .8, 0, cos(a) * r * .8], r * (b.q > 1 ? .07 : .045), r * .038, 7); b.det(0, () => { b.mat(o.knob ?? M.TRIM); b.tr(sin(a) * r * .5, 0, cos(a) * r * .5, 0, 0, 0, () => b.ball(r * .06, r * .06, r * .06, 6)); b.mat(o.spoke ?? M.WOOD); }); }
  b.mat(o.hub ?? M.TRIM); b.tr(0, -w * .8, 0, 0, 0, 0, () => b.lathe([[0, 0], [r * .12, 0], [r * .2, w * .4], [r * .2, w * 1.2], [r * .12, w * 1.6], [0, w * 1.6]], 14, { crease: 40, keep: true })); b.pop();
}
// ---------------- cloth ----------------
// half skirts that swing with the thighs, plus tails front and back. o: {m, len, r, flare, back, front, trim}
export function thighSkirt(b, D, o) {
  const { hip } = hs(D), L = o.len ?? .4, r = o.r ?? .13, fl = o.flare ?? .07; for (const s of S) { b.bone(P.sideBones(s).th); b.mat(o.m ?? M.CLOTH); const c = { a: s * (o.a ?? .95), arc: o.arc ?? 3.5, r0: r, r1: r + fl, sz: 1.05, flex: o.flex ?? .4, f: (u, v) => (b.q > 1 ? 0 : .011 * sin(u * PI * (o.folds ?? 9)) * v), nu: 16, nv: 8, th: .009 }; b.push(); b.move(-s * hip * .25, .06, 0); wrap(b, { ...c, y0: 0, y1: -L }); b.det(1, () => { b.mat(o.trim ?? M.TRIM); wrap(b, { ...c, y0: -L + .002, y1: -L - (o.hem ?? .022), r0: r + fl + .003, r1: r + fl + .006, f: (u, v) => .011 * sin(u * PI * (o.folds ?? 9)), nv: 1 }); if (o.trim2) { b.mat(o.trim2); wrap(b, { ...c, y0: -L * .86, y1: -L * .9, r0: r + fl * .86 + .004, r1: r + fl * .9 + .004, f: (u, v) => .0095 * sin(u * PI * (o.folds ?? 9)), nv: 1 }); } }); b.pop(); }
}
// hanging panel on the pelvis (or current bone) at angle a
export function panel(b, o) { const { a = 0, r = .15, w = .16, w1 = o.w1 ?? o.w ?? .16, len = .5, y = .05, m = M.CLOTH, tilt = .06 } = o; b.push(); b.move(sin(a) * r * (o.sx ?? 1.1), y, cos(a) * r * (o.sz ?? .86)); b.rot(a, 0, 0); b.rot(0, -tilt, 0); b.mat(m); const f = (u, v) => [(.5 - u) * lerp(w, w1, v), -v * len * (o.point ? 1 - o.point * pow(abs(u - .5) * 2, 1.2) : 1), (o.curl ?? .02) * cos((u - .5) * PI) + (b.q > 1 ? 0 : (o.fa ?? .008) * sin(u * PI * (o.folds ?? 3)) * v)]; b.shell(f, o.nu ?? 8, b.q > 1 ? 5 : 8, .008, { flex: (u, v) => v * (o.flex ?? .7), two: true }); if (o.trim !== null) b.det(1, () => { b.mat(o.trim ?? M.TRIM); b.shell((u, v) => { const p = f(u, 1), t = (o.tr ?? .007) * 2.2; return [p[0], p[1] + t * (1 - v), p[2] + .006]; }, o.nu ?? 8, 1, .012, { flex: () => o.flex ?? .7 }); b.flex = 0; if (o.em) { b.flex = .4; b.tr(0, -len * (o.ey ?? .6), (o.curl ?? .02) + .014, 0, 0, 0, () => P.emblem(b, o.em, w1 * .32, .008)); b.flex = 0; } }); b.pop(); }
export { HB, dims, M, FLAG, arc2, star, PI, TAU, lerp, clamp };
