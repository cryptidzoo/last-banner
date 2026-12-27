// Loose pieces: every chunk knocked off a building becomes a solid box that tumbles, bounces off the
// ground, piles up and comes to rest.
import { quat, v3 } from './math.js';
const { abs, max, min, sqrt, random, floor } = Math, R1 = a => (random() * 2 - 1) * a;
const CN = [[1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1], [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1]];
export class Debris {
  constructor(half, hgt, capRest = 1300) { this.half = half; this.hgt = hgt; this.act = []; this.rest = []; this.cap = capRest; this.pw = floor(half * 2 / 1.5) + 1; this.pile = new Float32Array(this.pw * this.pw); this.onland = null; }
  pc(x, z) { const w = this.pw, i = floor((x + this.half) / 1.5), j = floor((z + this.half) / 1.5); return i < 0 || j < 0 || i >= w || j >= w ? -1 : j * w + i; }
  floorAt(x, z) { const c = this.pc(x, z); return this.hgt(x, z) + (c < 0 ? 0 : this.pile[c]); }
  // M model, h half sizes, p,q pose, v,w speeds, row palette row
  add(M, h, p, q, v, w, row, burn, seed, sc = 1, life = 0) { if (this.act.length > 420) { const o = this.act.shift(); this.settle(o); } const L = sqrt(h[0] * h[0] + h[1] * h[1] + h[2] * h[2]); this.act.push({ M, h, p: [...p], q: [...q], v: [...v], w: [...w], row, burn, seed, sc, L, ii: 3 / (L * L), slow: 0, t: 0, life, hit: 0 }); }
  settle(b) { if (b.life) return; const c = this.pc(b.p[0], b.p[2]); const r = min(...b.h); if (c >= 0) this.pile[c] = min(2.6, this.pile[c] + r * min(1, b.h[0] * b.h[2] / .8) * .8); const d = new Float32Array(16); d.set([b.p[0], b.p[1], b.p[2], b.sc, b.q[0], b.q[1], b.q[2], b.q[3], b.row, b.burn, b.seed, 0, 0, 0, 0, 0]); this.rest.push({ M: b.M, d, r: b.L * 1.3 }); if (this.rest.length > this.cap) this.rest.splice(0, this.rest.length - this.cap); }
  step(dt) {
    const n = min(4, max(1, Math.ceil(dt / .018))), s = dt / n, keep = [];
    for (const b of this.act) {
      b.t += dt; let alive = true;
      for (let k = 0; k < n; k++) {
        b.v[1] -= 9.8 * s; for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * s; const wl = sqrt(b.w[0] ** 2 + b.w[1] ** 2 + b.w[2] ** 2); if (wl > .001) b.q = quat.norm(quat.mul(quat.axis(b.w[0] / wl, b.w[1] / wl, b.w[2] / wl, wl * s), b.q));
        const gy = this.floorAt(b.p[0], b.p[2]); if (b.p[1] - b.L > gy + .3) continue; let pen = 0;
        for (const c of CN) { const r = quat.rot(b.q, [c[0] * b.h[0], c[1] * b.h[1], c[2] * b.h[2]]), px = b.p[0] + r[0], py = b.p[1] + r[1], pz = b.p[2] + r[2], g = max(gy - .4, this.floorAt(px, pz)); const dp = g - py; if (dp <= 0) continue; if (dp > pen) pen = dp;
          const ux = b.v[0] + b.w[1] * r[2] - b.w[2] * r[1], uy = b.v[1] + b.w[2] * r[0] - b.w[0] * r[2], uz = b.v[2] + b.w[0] * r[1] - b.w[1] * r[0]; if (uy >= 0) continue; if (uy < -3 && b.hit < 3) { b.hit++; if (this.onland) this.onland(b, -uy); }
          const e = uy < -2 ? .22 : 0, jn = -(1 + e) * uy / (1 + b.ii * (r[0] * r[0] + r[2] * r[2])); let jx = -ux * .55 / (1 + b.ii * (r[1] * r[1] + r[2] * r[2])), jz = -uz * .55 / (1 + b.ii * (r[1] * r[1] + r[0] * r[0])); const jt = sqrt(jx * jx + jz * jz), mx = .75 * jn; if (jt > mx) { jx *= mx / jt; jz *= mx / jt; }
          b.v[0] += jx; b.v[1] += jn; b.v[2] += jz; b.w[0] += (r[1] * jz - r[2] * jn) * b.ii; b.w[1] += (r[2] * jx - r[0] * jz) * b.ii; b.w[2] += (r[0] * jn - r[1] * jx) * b.ii; }
        if (pen > 0) { b.p[1] += pen * .55; const f = 1 - 1.4 * s; b.w[0] *= f; b.w[1] *= f; b.w[2] *= f; }
        const sp = b.v[0] ** 2 + b.v[1] ** 2 + b.v[2] ** 2, ws = b.w[0] ** 2 + b.w[1] ** 2 + b.w[2] ** 2; b.slow = sp < .16 && ws < .35 && pen > 0 ? b.slow + s : 0; if (b.slow > .35 || b.t > 14) { this.settle(b); alive = false; break; }
      }
      if (alive && b.life && b.t > b.life) alive = false; if (alive) keep.push(b);
    } this.act = keep;
  }
  draw(R, d) { for (const b of this.act) { d[0] = b.p[0]; d[1] = b.p[1]; d[2] = b.p[2]; d[3] = b.sc * (b.life ? min(1, (b.life - b.t) * 3) : 1); d[4] = b.q[0]; d[5] = b.q[1]; d[6] = b.q[2]; d[7] = b.q[3]; d[8] = b.row; d[9] = b.burn; d[10] = b.seed; R.add(b.M, b.p[0], b.p[1] - b.L * .5, b.p[2], b.L * 1.3, d); } for (const b of this.rest) R.add(b.M, b.d[0], b.d[1] - b.r * .4, b.d[2], b.r, b.d); }
}
