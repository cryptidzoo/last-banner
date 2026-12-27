// What the eye adds to a battlefield and the rules never see: small cover round the camera, great shapes on the
// horizon, and shafts of light under a broken roof. All of it is made afresh from the map's own number.
import { Rng, TAU, clamp, lerp } from './math.js';
import { heightAt } from './maps.js';
import { coverModels, landModels, coverPalette } from './props.js';
import { OLDLAND, OLDCOVER } from './flora.js';
import { paletteRow } from './palette.js';
const { sin, cos, min, max, floor, sqrt, abs } = Math, ROW = 61, CELL = 32, NEAR = 104;
// how the shapes stand: how many, height as a share of their distance, how far out (in half fields), how deep they sit, spread
const STAND = { keep: [4, .1, 1.5, 2.6], butte: [8, .15, 1.35, 3], fang: [9, .17, 1.5, 3.2], cone: [5, .2, 1.8, 3.2], drowned: [8, .12, 1.25, 2.3], gem: [8, .14, 1.3, 2.8], stack: [6, .13, 1.4, 2.6], titancap: [9, .16, 1.25, 2.8], aqueduct: [4, .06, 1.25, 1.9], dish: [5, .08, 1.3, 2.2], column: [15, .5, 1.2, 3.2], arc: [3, .42, 1.7, 2.7], karst: [38, .17, 1.12, 3.4], spire: [15, .15, 1.25, 3.2], isle: [15, .2, 1.15, 3.2] };
const frac = x => x - floor(x), h21 = (x, y) => { let a = frac(x * .1031), b = frac(y * .1031), c = frac(x * .1031); const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); return frac((a + d + b + d) * (c + d)); };
export class Land {
  constructor(R, T, w, env) {
    this.R = R; this.T = T; this.w = w; const kinds = this.kinds = w.cover || OLDCOVER[w.id] || ['pebbles'], lk = w.land || OLDLAND[w.id], r = new Rng(T.map.seed ^ 0x1a4d); this.cm = coverModels(R, kinds); this.lm = lk ? landModels(R, lk) : []; R.palette(ROW, paletteRow(coverPalette(w))); this.cells = new Map(); this.far = []; this.sway = lk === 'isle';
    if (lk) { const [n, k, a, b] = STAND[lk], a0 = r.next() * TAU, H = max(T.half, 700); for (let i = 0; i < n; i++) { const an = a0 + (i + r.range(-.3, .3)) / n * TAU, q = max(abs(sin(an)), abs(cos(an))), d = H * lerp(a, b, r.next()) / q ** .6, x = sin(an) * d, z = cos(an) * d, s = d * k * r.range(.6, 1.25), M = this.lm[i % 3], face = Math.atan2(-x, -z) + (lk === 'arc' ? r.range(-.5, .5) : r.next() * TAU); let y = T.at(x, z); if (T.water !== null) y = max(y, T.water); if (lk === 'isle') y = (T.water ?? 0) + d * (i % 3 ? r.range(.0, .1) : r.range(.1, .2)) + s * .12; else if (lk === 'column') y -= s * .06; this.put(M, x, y, z, s, face); }
      if (lk === 'isle') for (let i = 0; i < 5; i++) { const an = a0 + i * 2.4, d = T.half * r.range(.72, 1.02), s = r.range(26, 64); this.put(this.lm[i % 3], sin(an) * d, max(heightAt(T, clamp(sin(an) * d, -T.half, T.half), clamp(cos(an) * d, -T.half, T.half)), T.water ?? 0) + r.range(95, 190), cos(an) * d, s, r.next() * TAU); } }
    this.shafts(env);
  }
  put(M, x, y, z, s, f) { const d = new Float32Array(16); d.set([x, y, z, s, 0, sin(f / 2), 0, cos(f / 2), ROW, 0, x * .37 + z, 0, 0, 0, 0, 0]); this.far.push({ M, d, r: M.radius * s, y }); }
  free() { for (const k in this.cm) this.cm[k].forEach(M => this.R.freeModel(M)); this.lm.forEach(M => this.R.freeModel(M)); }
  // the ground changed here: grow it again
  stir(x, z, r) { for (const [k, c] of this.cells) if (abs(c.x - x) < r + CELL && abs(c.z - z) < r + CELL) this.cells.delete(k); }
  grow(i, j) {
    const T = this.T, r = new Rng(((i * 73856093) ^ (j * 19349663) ^ T.map.seed) >>> 0), c = { x: (i + .5) * CELL, z: (j + .5) * CELL, L: [] }, L = c.L; for (let k = 0; k < 9; k++) { const x = (i + r.next()) * CELL, z = (j + r.next()) * CELL, kd = this.kinds[r.int(this.kinds.length)], v = r.int(3), n = 1 + r.int(4), s0 = r.range(.75, 1.35); for (let q = 0; q < n; q++) { const X = x + (q ? r.range(-3, 3) : 0), Z = z + (q ? r.range(-3, 3) : 0), a = r.next() * TAU, s = s0 * r.range(.7, 1.2); if (abs(X) > T.half - 3 || abs(Z) > T.half - 3) continue; const o = (floor((Z + T.half) / T.cell) * T.N + floor((X + T.half) / T.cell)) * 4; if (T.ctl[o] > 70) continue; const y = heightAt(T, X, Z), wet = T.water !== null && y < T.water + .12, pool = T.ctl[o + 1] > 170 && this.w.pool; if (kd === 'lotus' ? !(pool || wet && y > T.water - .9) : wet && !(kd === 'reeds' && y > T.water - .6) || pool && kd !== 'reeds') continue; const sx = heightAt(T, X + 1, Z) - heightAt(T, X - 1, Z), sz = heightAt(T, X, Z + 1) - heightAt(T, X, Z - 1); if (sx * sx + sz * sz > 1.4) continue; const d = new Float32Array(16), l = sqrt(sx * sx + sz * sz + 4), ax = -sz / l * .5, az = sx / l * .5, qw = sqrt(max(0, 1 - ax * ax - az * az)), cy = cos(a / 2), sy = sin(a / 2); d.set([X, kd === 'lotus' && wet ? T.water : y - .02, Z, s, ax * cy - az * sy, qw * sy, az * cy + ax * sy, qw * cy, ROW, 0, X * .37 + Z, 0, 0, 0, 0, 0]); L.push({ M: this.cm[kd][v], d }); } } return c;
  }
  draw(cam, t) {
    const R = this.R; for (const p of this.far) { if (this.sway) p.d[1] = p.y + sin(t * .11 + p.d[0]) * p.d[3] * .012; R.add(p.M, p.d[0], p.d[1], p.d[2], p.r, p.d); }
    if ((cam.agl ?? 0) > 70 || R.q.low) return; const px = cam.pos[0], pz = cam.pos[2], i0 = floor((px - NEAR) / CELL), i1 = floor((px + NEAR) / CELL), j0 = floor((pz - NEAR) / CELL), j1 = floor((pz + NEAR) / CELL); if (this.cells.size > 260) this.cells.clear(); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = i * 4096 + j; let c = this.cells.get(k); if (!c) this.cells.set(k, c = this.grow(i, j)); for (const q of c.L) { const dx = q.d[0] - px, dz = q.d[2] - pz, D = dx * dx + dz * dz; if (D < NEAR * NEAR * q.d[3]) R.add(q.M, q.d[0], q.d[1], q.d[2], q.M.radius * q.d[3], q.d); } }
  }
  // light through the cracks. The patches on the ground come from the same numbers in NORMAL_FS
  shafts(e) {
    const R = this.R, T = this.T, S = e.shafts; if (!S) { R.setShafts(null); return; } const [, C, , sd] = e.gobo, out = [], n = floor(T.half / C) + 1; for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) { const a = h21(i + sd, j + 3.7), b = h21(i + sd + 51.3, j + 9.1), c = h21(i + sd + 7.7, j + 71.9), w = h21(i + sd + 23.1, j + 31.7); if (w < .42) continue; const x = (i + .2 + .6 * a) * C, z = (j + .2 + .6 * b) * C, an = c * 3.1416, L = C * (.16 + .3 * w), W = C * (.05 + .09 * a); if (abs(x) > T.half || abs(z) > T.half) continue; const m = 3; for (let k = 0; k < m; k++) { const o = (k / (m - 1) - .5) * 1.3 * L, X = x + cos(an) * o, Z = z + sin(an) * o; out.push(X, heightAt(T, clamp(X, -T.half, T.half), clamp(Z, -T.half, T.half)) - 1, Z, W * (1.1 + .5 * frac(a * 7 + k * .37)) + L * .12, ...[1, 1, 1].map(v => v * S.k * (.6 + .7 * frac(b * 9 + k * .61))), S.h * (.85 + .3 * c)); } }
    R.setShafts(new Float32Array(out), e.sun);
  }
}
