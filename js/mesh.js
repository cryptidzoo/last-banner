// Procedural mesh builder. Every model in the game is made with this: chamfered plates, lathed
// parts, swept tubes, extruded shapes and curved shells, each tagged with a material slot,
// a bone, and wear / occlusion / cloth values that the unit shader uses.
import { quat, v3, TAU, PI, clamp } from './math.js';

export const MAT = { PRIMARY: 0, SECOND: 1, TRIM: 2, STEEL: 3, DARK: 4, CLOTH: 5, CLOTH2: 6, LEATHER: 7, SKIN: 8, GLOW: 9, GLOW2: 10, RUBBER: 11, TRACK: 12, WOOD: 13, BONE: 14, FUR: 15, GLASS: 16, STONE: 17, FLESH: 18, ACCENT: 19 };
export const FLAG = { TWIST: 1, PITCH: 2, WHEEL: 4, NOSHADOW: 8, CHAIN: 16 };

export class MB {
  constructor(q = 0) {
    this.q = q; this.pos = []; this.nrm = []; this.at = []; this.idx = [];
    this.p = [0, 0, 0]; this.r = [0, 0, 0, 1]; this.s = 1; this.mirror = false; this.stack = [];
    this.b0 = 0; this.b1 = 0; this.w = 0; this.m = 0; this.flag = 0; this.group = 0; this.ao = 1; this.flex = 0; this.tint = 128; this.seed = 7;
    this.bound = 0;
  }
  // ---- state ----
  push() { this.stack.push([this.p, this.r, this.s, this.b0, this.m, this.flag, this.group, this.ao, this.flex, this.mirror]); return this; }
  pop() { [this.p, this.r, this.s, this.b0, this.m, this.flag, this.group, this.ao, this.flex, this.mirror] = this.stack.pop(); return this; }
  at_(x, y, z, fn) { this.push(); this.move(x, y, z); fn(); return this.pop(); }
  tr(x, y, z, yaw, pitch, roll, fn) { this.push(); this.move(x, y, z); this.rot(yaw, pitch, roll); fn(); return this.pop(); }
  move(x, y, z) { this.p = v3.add(this.p, quat.rot(this.r, [x * this.s, y * this.s, z * this.s])); return this; }
  rot(y = 0, p = 0, r = 0) { this.r = quat.mul(this.r, quat.ypr(y, p, r)); return this; }
  scale(s) { this.s *= s; return this; }
  bone(b) { this.b0 = b; return this; }
  mat(m) { this.m = m; return this; }
  det(level, fn) { if (this.q <= level) fn(); return this; }      // detail only kept at quality <= level (0 = closest)
  rnd() { this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff; return this.seed / 0x7fffffff; }
  panel() { this.tint = 128 + Math.round((this.rnd() - 0.5) * 70); return this; }
  // mirror across local X=0: run fn twice, second time with x flipped; fn receives side (+1 left / -1 right)
  sides(fn) { fn(1); fn(-1); return this; }
  // ---- low level ----
  v(x, y, z, nx, ny, nz, wear = 0, flex, ao) {
    const P = quat.rot(this.r, [x * this.s, y * this.s, z * this.s]), N = quat.rot(this.r, [nx, ny, nz]), i = this.pos.length / 3;
    const X = P[0] + this.p[0], Y = P[1] + this.p[1], Z = P[2] + this.p[2]; this.pos.push(X, Y, Z); this.nrm.push(N[0], N[1], N[2]);
    const l = X * X + Y * Y + Z * Z; if (l > this.bound) this.bound = l;
    this.at.push(this.b0, this.b1, this.w, this.m, this.flag, this.group, wear, flex === undefined ? this.flex : flex, ao === undefined ? this.ao : ao, this.tint); return i;
  }
  t(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  segs(n) { return Math.max(this.q >= 3 ? 4 : this.q === 2 ? 5 : 6, Math.round(n * [1, 0.6, 0.4, 0.28][this.q])); }
  // ---- primitives ----
  // Chamfered box centred at origin. o: {tx,tz} top scale, {bx,bz} bottom scale, {sx,sz} top shift
  box(w, h, d, bev = 0.08, o = {}) {
    this.panel();
    const { tx = 1, tz = 1, bx = 1, bz = 1, sx = 0, sz = 0 } = o, hw = w / 2, hh = h / 2, hd = d / 2, wear = o.wear ?? 1;
    let c = Math.min(bev, 0.45 * Math.min(w, h, d)); const flat = this.q >= 2 || c <= 0; if (flat) c = 0;
    const P = (x, y, z) => { const t = (y + hh) / h, kx = bx + (tx - bx) * t, kz = bz + (tz - bz) * t; return [x * kx + sx * t, y, z * kz + sz * t]; };
    const faces = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    // face normal with taper taken into account
    const fn = f => {
      if (f[1]) return f; const hx = f[0] ? f[0] : 0, hz = f[2] ? f[2] : 0;
      const slope = hx ? ((tx - bx) * hw + hx * sx) / h : ((tz - bz) * hd + hz * sz) / h, l = Math.hypot(1, slope); return [hx / l, -slope / l, hz / l];
    };
    const vid = {}, key = (x, y, z, f, e) => x + ',' + y + ',' + z + ',' + f + ',' + e;
    const corner = (x, y, z, fi, e) => {
      const k = key(x, y, z, fi, e); if (k in vid) return vid[k]; const f = faces[fi];
      const px = x * (hw - (f[0] ? 0 : c)), py = y * (hh - (f[1] ? 0 : c)), pz = z * (hd - (f[2] ? 0 : c)), q = P(px, py, pz), n = fn(f); return vid[k] = this.v(q[0], q[1], q[2], n[0], n[1], n[2], e ? wear : 0);
    };
    faces.forEach((f, fi) => {
      if (o.skip && o.skip.includes(fi)) return;
      const a = f[0] ? [[f[0], -1, -1], [f[0], 1, -1], [f[0], 1, 1], [f[0], -1, 1]] : f[1] ? [[-1, f[1], -1], [-1, f[1], 1], [1, f[1], 1], [1, f[1], -1]] : [[-1, -1, f[2]], [1, -1, f[2]], [1, 1, f[2]], [-1, 1, f[2]]];
      const s = f[0] + f[1] + f[2], i = a.map(p => corner(p[0], p[1], p[2], fi, 0)); if (s > 0) this.quad(i[0], i[1], i[2], i[3]); else this.quad(i[3], i[2], i[1], i[0]);
    });
    if (!flat) {
      const F = (ax, s) => ax * 2 + (s > 0 ? 0 : 1), orient = (ids, nx, ny, nz) => {
        const g = i => [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]], a = g(ids[0]), b = g(ids[1]), cc = g(ids[2]), n = v3.cross(v3.sub(b, a), v3.sub(cc, a)), w = quat.rot(this.r, [nx, ny, nz]); return v3.dot(n, w) < 0 ? ids.reverse() : ids;
      };
      for (let ax = 0; ax < 3; ax++) { const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3; for (const s1 of [1, -1]) for (const s2 of [1, -1]) { const pt = (s, f) => { const p = [0, 0, 0]; p[ax] = s; p[a1] = s1; p[a2] = s2; return corner(p[0], p[1], p[2], f, 1); }; const n = [0, 0, 0]; n[a1] = s1; n[a2] = s2; const i = orient([pt(-1, F(a1, s1)), pt(1, F(a1, s1)), pt(1, F(a2, s2)), pt(-1, F(a2, s2))], ...n); this.quad(...i); } }
      for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) this.t(...orient([corner(x, y, z, F(0, x), 1), corner(x, y, z, F(1, y), 1), corner(x, y, z, F(2, z), 1)], x, y, z));
    }
    return this;
  }
  // Surface of revolution around Y. profile: [[r,y,(wear)],...] from bottom to top.
  // o: {sx,sz} squash, {arc,start} partial sweep, {crease} degrees, {nx} ellipse power
  lathe(prof, seg = 16, o = {}) {
    this.panel();
    const n = o.exact ? seg : this.segs(seg), { sx = 1, sz = 1, arc = TAU, start = 0, crease = 38 } = o, cos = Math.cos(crease * PI / 180);
    let pr = prof; if (this.q >= 2 && prof.length > 4 && !o.keep) { pr = prof.filter((p, i) => i === 0 || i === prof.length - 1 || i % 2 === 0); }
    const dirs = []; for (let i = 0; i < pr.length - 1; i++) { const dr = pr[i + 1][0] - pr[i][0], dy = pr[i + 1][1] - pr[i][1], l = Math.hypot(dr, dy) || 1; dirs.push([dy / l, -dr / l, l]); }
    const ring = (p, nr, ny, w) => { const r = []; for (let j = 0; j <= n; j++) { const a = start + arc * j / n, s = Math.sin(a), c = Math.cos(a); let nx = s * nr / sx, nz = c * nr / sz, l = Math.hypot(nx, ny, nz) || 1; r.push(this.v(s * p[0] * sx, p[1], c * p[0] * sz, nx / l, ny / l, nz / l, w)); } return r; };
    let total = 0; for (const d of dirs) total += d[2];
    for (let i = 0; i < dirs.length; i++) {
      const d = dirs[i], pd = dirs[i - 1], nd = dirs[i + 1], sm = (a, b) => b && a[0] * b[0] + a[1] * b[1] > cos ? [a[0] + b[0], a[1] + b[1]] : [a[0], a[1]];
      const n0 = sm(d, pd), n1 = sm(d, nd), l0 = Math.hypot(...n0), l1 = Math.hypot(...n1), w = pr[i][2] ?? (d[2] < total * 0.06 && this.q < 2 ? 1 : 0);
      const a = ring(pr[i], n0[0] / l0, n0[1] / l0, w), b = ring(pr[i + 1], n1[0] / l1, n1[1] / l1, w);
      for (let j = 0; j < n; j++) { if (pr[i][0] > 1e-6) this.t(a[j], a[j + 1], b[j + 1]); if (pr[i + 1][0] > 1e-6) this.t(a[j], b[j + 1], b[j]); }
    }
    return this;
  }
  // capped cylinder along Y from y=0 to h
  cyl(r0, r1, h, seg = 12, bev = 0) {
    const b = this.q >= 2 ? 0 : Math.min(bev, r0 * 0.5 || 1, r1 * 0.5 || 1, h * 0.4);
    return this.lathe(b > 0 ? [[0, 0], [r0 - b, 0], [r0, b, 0], [r1, h - b, 1], [r1 - b, h], [0, h]] : [[0, 0], [r0, 0], [r1, h], [0, h]], seg, { keep: true });
  }
  // cylinder between two points
  rod(a, b, r0, r1 = r0, seg = 8, bev = 0) { const d = v3.sub(b, a); this.push(); this.move(...a); this.r = quat.mul(this.r, quat.aimY(d, [0, 0, 1])); this.cyl(r0, r1, v3.len(d), seg, bev); return this.pop(); }
  torus(R, r, seg = 16, seg2 = 8, arc = TAU, start = 0) {
    this.panel(); const n = this.segs(seg), m = Math.max(4, this.segs(seg2)), base = []; for (let i = 0; i <= n; i++) { const a = start + arc * i / n, s = Math.sin(a), c = Math.cos(a); for (let j = 0; j <= m; j++) { const b = TAU * j / m, cr = Math.cos(b), sr = Math.sin(b); base.push(this.v(s * (R + r * cr), r * sr, c * (R + r * cr), s * cr, sr, c * cr)); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; this.quad(base[a], base[b], base[b + 1], base[a + 1]); } return this;
  }
  ball(rx, ry = rx, rz = rx, seg = 14, y0 = -1, y1 = 1) { // ellipsoid, optionally cut between y0..y1 (unit)
    const k = Math.max(3, Math.round(this.segs(seg) / 2 * (y1 - y0) / 2) + 1), pr = []; const a0 = Math.asin(clamp(y0, -1, 1)), a1 = Math.asin(clamp(y1, -1, 1));
    for (let i = 0; i <= k; i++) { const a = a0 + (a1 - a0) * i / k; pr.push([Math.max(0, Math.cos(a)), Math.sin(a) * ry, 0]); }
    return this.lathe(pr, seg, { sx: rx, sz: rz, crease: 80, keep: true });
  }
  // round tube through points; radius may be a number or function of t
  tube(pts, r, seg = 8, cap = true) {
    this.panel(); const n = Math.max(3, this.q === 0 ? seg : Math.min(seg, this.q === 1 ? 6 : 4)), rf = typeof r === 'function' ? r : () => r; let prev = null, fwd = [0, 0, 1];
    for (let i = 0; i < pts.length; i++) {
      const d = v3.norm(v3.sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)])); let x = v3.cross(d, fwd); if (v3.len(x) < 0.1) x = v3.cross(d, [1, 0, 0]); x = v3.norm(x); const z = v3.cross(x, d); fwd = z; const rr = rf(i / (pts.length - 1)), ring = [];
      for (let j = 0; j <= n; j++) { const a = TAU * j / n, c = Math.cos(a), s = Math.sin(a), nn = [x[0] * c - z[0] * s, x[1] * c - z[1] * s, x[2] * c - z[2] * s]; ring.push(this.v(pts[i][0] + nn[0] * rr, pts[i][1] + nn[1] * rr, pts[i][2] + nn[2] * rr, ...nn)); }
      if (prev) for (let j = 0; j < n; j++) this.quad(prev[j], prev[j + 1], ring[j + 1], ring[j]);
      if (cap && (i === 0 || i === pts.length - 1)) { const e = i === 0 ? v3.mul(d, -1) : d, c = this.v(...pts[i], ...e), rg = ring.map(k => { const q = this.pos.length / 3; this.pos.push(this.pos[k * 3], this.pos[k * 3 + 1], this.pos[k * 3 + 2]); const N = quat.rot(this.r, e); this.nrm.push(...N); this.at.push(...this.at.slice(k * 10, k * 10 + 10)); return q; }); for (let j = 0; j < n; j++) i === 0 ? this.t(c, rg[j + 1], rg[j]) : this.t(c, rg[j], rg[j + 1]); }
      prev = ring;
    } return this;
  }
  // flat polygon (x,y) extruded along z, centred on z=0, chamfered rim; ridge: raise the centre line for blades
  extrude(poly, d, bev = 0, o = {}) {
    this.panel(); let area = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; area += a[0] * b[1] - b[0] * a[1]; } if (area < 0) poly = [...poly].reverse();
    const n = poly.length, hd = d / 2, b = this.q >= 2 ? 0 : bev, inset = b > 0 ? insetPoly(poly, b) : poly, tri = earclip(poly);
    for (const s of [1, -1]) { const f = inset.map(p => this.v(p[0], p[1], s * hd, 0, 0, s)); for (const t of tri) s > 0 ? this.t(f[t[0]], f[t[1]], f[t[2]]) : this.t(f[t[2]], f[t[1]], f[t[0]]); }
    if (this.q >= 3 && !o.rim) return this;
    for (let i = 0; i < n; i++) {
      const a = poly[i], c = poly[(i + 1) % n], ex = c[0] - a[0], ey = c[1] - a[1], l = Math.hypot(ex, ey) || 1, nx = ey / l, ny = -ex / l;
      if (b > 0) { const ia = inset[i], ic = inset[(i + 1) % n], zz = hd - b * (o.sharp ?? 1); for (const s of [1, -1]) { const k = 0.7071, q = [this.v(ia[0], ia[1], s * hd, nx * k, ny * k, s * k, 1), this.v(ic[0], ic[1], s * hd, nx * k, ny * k, s * k, 1), this.v(c[0], c[1], s * zz, nx * k, ny * k, s * k, 1), this.v(a[0], a[1], s * zz, nx * k, ny * k, s * k, 1)]; s > 0 ? this.quad(q[3], q[2], q[1], q[0]) : this.quad(q[0], q[1], q[2], q[3]); } if (zz > 1e-4) this.quad(this.v(a[0], a[1], -zz, nx, ny, 0), this.v(c[0], c[1], -zz, nx, ny, 0), this.v(c[0], c[1], zz, nx, ny, 0), this.v(a[0], a[1], zz, nx, ny, 0)); }
      else this.quad(this.v(a[0], a[1], -hd, nx, ny, 0), this.v(c[0], c[1], -hd, nx, ny, 0), this.v(c[0], c[1], hd, nx, ny, 0), this.v(a[0], a[1], hd, nx, ny, 0));
    } return this;
  }
  // blade: double-edged, lies in XY plane pointing +Y, width profile function
  blade(len, w, thick, o = {}) {
    this.panel(); const wf = o.wf || (t => t < 0.82 ? 1 : 1 - Math.pow((t - 0.82) / 0.18, 1.4)), n = o.n || (this.q === 0 ? 14 : this.q === 1 ? 7 : 3), cf = o.cf || (() => 0); let pr = null;
    for (let i = 0; i <= n; i++) { const t = i / n, y = t * len, hw = Math.max(1e-4, w / 2 * wf(t)), th = thick / 2 * (t > 0.9 ? 1 - (t - 0.9) * 8 : 1), cx = cf(t) * len, k = Math.hypot(hw, th), nx = th / k, nz = hw / k, r = []; for (const s of [1, -1]) r.push(this.v(cx - hw, y, 0, -nx, 0, s * nz, 1), this.v(cx, y, s * th, 0, 0, s, 0), this.v(cx + hw, y, 0, nx, 0, s * nz, 1)); if (pr) { this.quad(pr[0], pr[1], r[1], r[0]); this.quad(pr[1], pr[2], r[2], r[1]); this.quad(pr[4], pr[3], r[3], r[4]); this.quad(pr[5], pr[4], r[4], r[5]); } pr = r; } return this;
  }
  // thick curved shell from a parametric surface f(u,v)->[x,y,z], u,v in 0..1. Outward normal is du x dv.
  shell(f, nu, nv, th = 0.02, o = {}) {
    this.panel(); const k = [1, 0.6, 0.45, 0.34][this.q], U = Math.max(2, Math.round(nu * k)), V = Math.max(1, Math.round(nv * k)), e = 1e-3;
    const N = (u, v) => { const a = f(Math.min(1, u + e), v), b = f(Math.max(0, u - e), v), c = f(u, Math.min(1, v + e)), d = f(u, Math.max(0, v - e)); return v3.norm(v3.cross(v3.sub(a, b), v3.sub(c, d))); };
    const g0 = [], g1 = [], fx = o.flex, two = !o.one;
    for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) { const u = i / U, v = j / V, p = f(u, v), n = N(u, v), edge = (i === 0 || i === U || j === 0 || j === V) && !fx ? 0.6 : 0, F = fx ? fx(u, v) : undefined; if (o.skin) { const s = o.skin(u, v); this.b0 = s[0]; this.b1 = s[1]; this.w = s[2]; } g0.push(this.v(...p, ...n, edge, F)); if (two) g1.push(this.v(p[0] - n[0] * th, p[1] - n[1] * th, p[2] - n[2] * th, -n[0], -n[1], -n[2], 0, F, this.ao * 0.6)); }
    if (o.skin) { this.b1 = 0; this.w = 0; }
    const W = V + 1; for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const a = i * W + j; this.quad(g0[a], g0[a + W], g0[a + W + 1], g0[a + 1]); if (two) this.quad(g1[a], g1[a + 1], g1[a + W + 1], g1[a + W]); }
    if (two && this.q < 2 && !fx) { const rim = []; for (let i = 0; i < U; i++) rim.push([i * W, (i + 1) * W]); for (let j = 0; j < V; j++) rim.push([U * W + j, U * W + j + 1]); for (let i = U; i > 0; i--) rim.push([i * W + V, (i - 1) * W + V]); for (let j = V; j > 0; j--) rim.push([j, j - 1]);
      for (const [a, b] of rim) { const g = i => [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]], A = g(g0[a]), B = g(g0[b]), C = g(g1[a]), D = g(g1[b]), n = v3.norm(v3.cross(v3.sub(C, A), v3.sub(B, A))); const raw = (p) => { const i = this.pos.length / 3; this.pos.push(...p); this.nrm.push(...n); this.at.push(this.b0, this.b1, this.w, this.m, this.flag, this.group, 1, 0, this.ao, this.tint); return i; }; this.quad(raw(A), raw(C), raw(D), raw(B)); } }
    return this;
  }
  rivet(x, y, z, r, nx = 0, ny = 0, nz = 1) { if (this.q > 0) return this; this.push(); this.move(x, y, z); this.r = quat.mul(this.r, quat.aimY([nx, ny, nz], [0, 1, 0.01])); this.lathe([[r, 0], [r * 0.8, r * 0.45], [0, r * 0.7]], 6, { crease: 80, exact: true }); return this.pop(); }
  rivetRow(a, b, n, r, nr = [0, 0, 1]) { if (this.q > 0) return this; for (let i = 0; i < n; i++) { const p = v3.lerp(a, b, n > 1 ? i / (n - 1) : 0.5); this.rivet(...p, r, ...nr); } return this; }
  // ---- output ----
  build() {
    const n = this.pos.length / 3, buf = new ArrayBuffer(n * 28), f = new Float32Array(buf), i8 = new Int8Array(buf), u8 = new Uint8Array(buf), c = x => clamp(Math.round(x * 127), -127, 127), u = x => clamp(Math.round(x * 255), 0, 255);
    for (let i = 0; i < n; i++) { const o = i * 28, a = i * 10, A = this.at; f[i * 7] = this.pos[i * 3]; f[i * 7 + 1] = this.pos[i * 3 + 1]; f[i * 7 + 2] = this.pos[i * 3 + 2]; i8[o + 12] = c(this.nrm[i * 3]); i8[o + 13] = c(this.nrm[i * 3 + 1]); i8[o + 14] = c(this.nrm[i * 3 + 2]); i8[o + 15] = c(A[a + 8]); u8[o + 16] = A[a]; u8[o + 17] = A[a + 1]; u8[o + 18] = u(A[a + 2]); u8[o + 19] = A[a + 3]; u8[o + 20] = A[a + 4]; u8[o + 21] = A[a + 5]; u8[o + 22] = u(A[a + 6]); u8[o + 23] = u(A[a + 7]); u8[o + 24] = A[a + 9]; }
    return { vb: buf, ib: new Uint32Array(this.idx), count: this.idx.length, verts: n, radius: Math.sqrt(this.bound) };
  }
}

function insetPoly(p, d) {
  const n = p.length, r = []; for (let i = 0; i < n; i++) { const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n]; let e1 = [b[0] - a[0], b[1] - a[1]], e2 = [c[0] - b[0], c[1] - b[1]]; const l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1; const n1 = [-e1[1] / l1, e1[0] / l1], n2 = [-e2[1] / l2, e2[0] / l2]; let m = [n1[0] + n2[0], n1[1] + n2[1]]; const k = Math.min(3, 2 / Math.max(0.2, m[0] * m[0] + m[1] * m[1])); r.push([b[0] + m[0] * d * k, b[1] + m[1] * d * k]); } return r;
}
export function earclip(p) {
  const idx = p.map((_, i) => i), out = [], cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let guard = 0;
  while (idx.length > 3 && guard++ < 2000) { let ok = false; for (let i = 0; i < idx.length; i++) { const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length]; if (cr(p[a], p[b], p[c]) <= 1e-12) continue; let inside = false; for (const k of idx) { if (k === a || k === b || k === c) continue; const q = p[k]; if (cr(p[a], p[b], q) >= 0 && cr(p[b], p[c], q) >= 0 && cr(p[c], p[a], q) >= 0) { inside = true; break; } } if (inside) continue; out.push([a, b, c]); idx.splice(i, 1); ok = true; break; } if (!ok) { idx.pop(); } }
  if (idx.length === 3) out.push([...idx]); return out;
}
export const arc2 = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
export const star = (n, R, r, rot = PI / 2) => Array.from({ length: n * 2 }, (_, i) => { const a = rot + PI * i / n, k = i % 2 ? r : R; return [Math.cos(a) * k, Math.sin(a) * k]; });
