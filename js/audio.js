// Last Banner - every sound in the game, synthesised in code. Nothing is loaded.
//
// Part 1  signal toolbox: generators that write layers into a Float32Array and
//         yield often, so a caller can stop between any two small chunks.
// Part 2  RECIPES: one entry per sound, instrument and ambience loop.
// Part 3  Score: a generative composer that returns bars of note events (pure).
// Part 4  Sound: the Web Audio side (voices, buses, bed, ambience, music).
// Parts 1-3 touch no browser API and run in Node.

const TAU = Math.PI * 2, { sin, cos, exp, pow, abs, min, max, floor, ceil, sqrt, tan, PI } = Math;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, sat01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
const smooth = (a, b, x) => { const t = sat01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const N32 = 4.656612873077393e-10;

class Rng {
  constructor(s) { this.s = s | 0; }
  next() { let t = this.s = this.s + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  u(a, b) { return a + (b - a) * this.next(); }
  j(x, a = .1) { return x * (1 + (this.next() * 2 - 1) * a); }   // jitter by +-a
  pick(a) { return a[floor(this.next() * a.length)]; }
  int() { return this.next() * 4294967296 | 0; }
}

// ───────────────────────────── 1. toolbox ─────────────────────────────
const CHUNK = 1024, CTL = 32;

// Filtered noise. g is the RMS level whatever the bandwidth. The cutoff glides
// f -> f1 (time constant ft) or, with fe, follows the envelope (f1 at rest, f at peak).
function* gNoise(o, sr, r, t0, p) {
  const { t = 'lp', f = 1000, f1 = f, ft = .1, fe = 0, q = .7, a = .0004, h = 0, d = .1, g = 1, up = 1, x2 = 0, fl = 0, fr = 12, pink = 0 } = p;
  const i0 = floor(t0 * sr), A = max(6, floor(a * sr)), H = floor(h * sr), n = min(o.length - i0, A + H + ceil(7 * d * sr));
  if (n <= 0) return;
  const kd = exp(-1 / (d * sr)), T = t === 'lp' ? 0 : t === 'bp' ? 1 : 2, ny = sr / 2, k = 1 / q;
  let seed = r.int(), e = 0, c1 = 0, c2 = 0, d1 = 0, d2 = 0, fv = 1, fs = 0, fn = 0, p0 = 0, p1 = 0, p2 = 0;
  for (let c = 0; c < n; c += CHUNK) {
    const ce = min(n, c + CHUNK);
    for (let s = c; s < ce; s += CTL) {
      const s1 = min(ce, s + CTL);
      let fc = fe ? f1 * pow(f / f1, e) : f1 * pow(f / f1, exp(-s / sr / ft)); fc = clamp(fc, 20, ny * .92);
      const w = tan(PI * fc / sr), a1 = 1 / (1 + w * (w + k)), a2 = w * a1, a3 = w * a2;
      const bw = T === 0 ? fc * 1.1 : T === 1 ? fc / q * 1.57 : max(ny * .1, ny - fc);
      const norm = 1.732 * min(9, sqrt(ny / min(ny, bw))) * g * (T === 1 ? k : 1) * (pink ? 1.6 : 1);
      if (fl) { if (fn <= 0) { fn = max(1, floor(sr / (fr * r.u(.6, 1.5)) / CTL)); fs = (1 - fl * r.next() - fv) / fn; } fn--; fv += fs; }
      const m = norm * fv;
      for (let i = s; i < s1; i++) {
        seed = Math.imul(seed, 1664525) + 1013904223 | 0; let x = seed * N32;
        if (pink) { p0 = .99765 * p0 + x * .099046; p1 = .963 * p1 + x * .2965164; p2 = .57 * p2 + x * 1.0526913; x = (p0 + p1 + p2 + x * .1848) * .3; }
        let v3 = x - c2, v1 = a1 * c1 + a2 * v3, v2 = c2 + a2 * c1 + a3 * v3; c1 = 2 * v1 - c1; c2 = 2 * v2 - c2;
        x = T === 0 ? v2 : T === 1 ? v1 : x - k * v1 - v2;
        if (x2) { v3 = x - d2; v1 = a1 * d1 + a2 * v3; v2 = d2 + a2 * d1 + a3 * v3; d1 = 2 * v1 - d1; d2 = 2 * v2 - d2; x = T === 0 ? v2 : T === 1 ? v1 * k : x - k * v1 - v2; }
        if (i < A) e = up === 1 ? (i + 1) / A : pow((i + 1) / A, up); else if (i > A + H) e *= kd;
        o[i0 + i] += x * e * m;
      }
    }
    yield;
  }
}

// Tone with exponential pitch glide, optional FM, vibrato, pitch jitter, tremolo. Shapes: sin, saw (band limited), tri.
function* gTone(o, sr, r, t0, p) {
  const { w = 'sin', f = 200, f1 = f, ft = .05, a = .001, h = 0, d = .2, g = 1, up = 1, fm = 0, fi = 0, fd = .1, vr = 5, vd = 0, jt = 0, am = 0, ad = 0, ph = 0 } = p;
  const i0 = floor(t0 * sr), A = max(6, floor(a * sr)), H = floor(h * sr), n = min(o.length - i0, A + H + ceil(7 * d * sr));
  if (n <= 0) return;
  const kd = exp(-1 / (d * sr)), kf = exp(-1 / (ft * sr)), ki = exp(-1 / (fd * sr)), W = w === 'sin' ? 0 : w === 'saw' ? 1 : 2, isr = 1 / sr;
  let e = 0, x = ph, y = 0, df = f - f1, ix = fi, jv = 0, jg = 0;
  for (let c = 0; c < n; c += CHUNK) {
    const ce = min(n, c + CHUNK);
    for (let s = c; s < ce; s += CTL) {
      const s1 = min(ce, s + CTL);
      if (jt) { if (!(s / CTL % 6)) jg = r.u(-jt, jt); jv += (jg - jv) * .2; }
      const mul = (1 + (vd ? vd * sin(TAU * vr * s * isr) : 0) + jv) * isr, m = g * (am ? 1 - ad * (.5 + .5 * sin(TAU * am * s * isr)) : 1);
      for (let i = s; i < s1; i++) {
        df *= kf; const inc = max(0, (f1 + df) * mul); x += inc; if (x >= 1) x -= floor(x);
        let v;
        if (W === 0) { if (fi) { y += inc * fm; if (y >= 1) y -= floor(y); ix *= ki; v = sin(TAU * x + ix * sin(TAU * y)); } else v = sin(TAU * x); }
        else if (W === 1) { v = 2 * x - 1; if (x < inc) { const q = x / inc; v -= q + q - q * q - 1; } else if (x > 1 - inc) { const q = (x - 1) / inc; v -= q * q + q + q + 1; } }
        else v = 1 - 4 * abs(x - .5);
        if (i < A) e = up === 1 ? (i + 1) / A : pow((i + 1) / A, up); else if (i > A + H) e *= kd;
        o[i0 + i] += v * e * m;
      }
    }
    yield;
  }
}

// Struck resonator bank: modes f*k[i] with decay d*k^-dk, excited by a short noise burst.
function* gModes(o, sr, r, t0, p) {
  const { f = 400, k = [1], d = .2, dk = .5, g = 1, ex = .0015, tilt = .35, beat = 0, sp = .01 } = p, i0 = floor(t0 * sr);
  const E = max(3, floor(ex * sr)), X = new Float32Array(E); let en = 0; for (let i = 0; i < E; i++) { X[i] = r.u(-1, 1) * sin(PI * (i + 1) / (E + 1)); en += X[i] * X[i]; } X[0] += .5; en = 1 / sqrt(en + .3);
  for (let m = 0; m < k.length * (beat ? 2 : 1); m++) {
    const j = beat ? m >> 1 : m, fr = f * k[j] * r.u(1 - sp, 1 + sp) + (beat && m & 1 ? beat * r.u(.6, 1.6) : 0); if (fr > sr * .45) continue;
    const tau = d * pow(k[j], -dk) * r.u(.75, 1.3), R = exp(-1 / (tau * sr)), w = TAU * fr / sr, b1 = 2 * R * cos(w), b2 = -R * R, gg = g * sin(w) * en * r.u(.5, 1) / (1 + j * tilt) * (beat ? .7 : 1);
    const n = min(o.length - i0, E + ceil(7 * tau * sr)); let y1 = 0, y2 = 0;
    for (let c = 0; c < n; c += CHUNK * 2) { const ce = min(n, c + CHUNK * 2); for (let i = c; i < ce; i++) { const y = (i < E ? X[i] * gg : 0) + b1 * y1 + b2 * y2; y2 = y1; y1 = y; o[i0 + i] += y; } yield; }
  }
}

// Shower of tiny damped knocks: debris, sparks, bubbles, drops, rattle.
function* gGrains(o, sr, r, t0, p) {
  const { dur = 1, n = 50, f = [500, 3000], d = [.002, .01], g = 1, pw = 2, sh = 1, fade = 1, bend = 0 } = p; let work = 0;
  for (let q = 0; q < n; q++) {
    const u = pow(r.next(), sh), i0 = floor((t0 + u * dur) * sr), fr = min(sr * .42, f[0] * pow(f[1] / f[0], r.next())), tau = r.u(d[0], d[1]), am = g * pow(r.next(), pw) * (1 - u * fade);
    const N = min(o.length - i0, ceil(6 * tau * sr)), R = exp(-1 / (tau * sr)); if (N <= 0) continue;
    let e = am, x = 0, inc = TAU * fr / sr; const kb = bend ? exp(bend / (tau * sr)) : 1, att = min(N, max(3, floor(sr * .0004)));
    for (let i = 0; i < N; i++) { x += inc; inc *= kb; e *= R; o[i0 + i] += sin(x) * e * (i < att ? i / att : 1); }
    work += N; if (work > 1500) { work = 0; yield; }
  }
}

const addTo = (o, i0, x, a, b, k) => { for (let i = a; i < b; i++) o[i0 + i] += x[i] * k; };
// n detuned saws with their own drift, optional 24 dB lowpass that opens with the envelope, body resonances, bow or breath noise.
function* gEns(o, sr, r, t0, p) {
  const { f = 110, n = 5, det = 9, vr = 5, vd = .003, a = .1, h = 0, d = .3, g = 1, c0 = 300, c1 = 1500, body = [], br = 0, brf = 2000, up = 1, hold = 0, over = 0 } = p;
  const i0 = floor(t0 * sr), A = max(8, floor(a * sr)), H = hold ? o.length : floor(h * sr), N = min(o.length - i0, A + H + ceil(7 * d * sr)); if (N <= 0) return;
  const x = new Float32Array(N), isr = 1 / sr;
  for (let v = 0; v < n; v++) {
    const base = f * pow(2, (n > 1 ? (v / (n - 1) * 2 - 1) * det + r.u(-2, 2) : 0) / 1200), rt = vr * r.u(.8, 1.2), dep = vd * r.u(.6, 1.3), p0 = r.next() * 6.3, q0 = r.next() * 6.3, ql = r.u(.2, .7), gn = r.u(.7, 1); let ph = r.next(), dr = 0;
    for (let c = 0; c < N; c += CHUNK) {
      const ce = min(N, c + CHUNK);
      for (let s = c; s < ce; s += CTL) {
        const s1 = min(ce, s + CTL), tt = s * isr; dr += (r.u(-.004, .004) - dr) * .06;
        const inc = base * (1 + dep * min(1, tt * 2) * sin(TAU * rt * tt + p0) + dr) * isr, m = gn * (.88 + .12 * sin(TAU * ql * tt + q0));
        for (let i = s; i < s1; i++) { ph += inc; if (ph >= 1) ph -= 1; let y = 2 * ph - 1; if (ph < inc) { const q = ph / inc; y -= q + q - q * q - 1; } else if (ph > 1 - inc) { const q = (ph - 1) / inc; y -= q * q + q + q + 1; } x[i] += y * m; }
      }
      yield;
    }
  }
  const B = body.map(([bf, bq, bg]) => { const w = tan(PI * min(bf, sr * .45) / sr), k = 1 / bq, a1 = 1 / (1 + w * (w + k)); return [a1, w * a1, w * w * a1, bg * k, 0, 0]; });
  const kd = exp(-1 / (d * sr)), ng = g / sqrt(n); let e = 0, l1 = 0, l2 = 0, l3 = 0, l4 = 0, seed = r.int(), b1 = 0, b2 = 0; const bw = tan(PI * min(brf, sr * .45) / sr), ba = 1 / (1 + bw * (bw + 1.2));
  for (let c = 0; c < N; c += CHUNK) {
    const ce = min(N, c + CHUNK);
    for (let s = c; s < ce; s += CTL) {
      const s1 = min(ce, s + CTL), ov = over ? 1 + over * exp(-pow((s - A) / (.12 * sr), 2)) : 1, fc = min(sr * .4, c0 + (c1 - c0) * e * e * ov), w = tan(PI * fc / sr), k1 = 1.7, a1 = 1 / (1 + w * (w + k1)), a2 = w * a1, a3 = w * a2;
      for (let i = s; i < s1; i++) {
        if (i < A) e = up === 1 ? (i + 1) / A : pow((i + 1) / A, up); else if (i > A + H) e *= kd;
        let y = x[i], z = 0;
        if (br) { seed = Math.imul(seed, 1664525) + 1013904223 | 0; const v3 = seed * N32 - b2, v1 = ba * b1 + bw * ba * v3, v2 = b2 + bw * ba * b1 + bw * bw * ba * v3; b1 = 2 * v1 - b1; b2 = 2 * v2 - b2; z = v1 * br * 3; }
        let v3 = y - l2, v1 = a1 * l1 + a2 * v3, v2 = l2 + a2 * l1 + a3 * v3; l1 = 2 * v1 - l1; l2 = 2 * v2 - l2; y = v2;
        v3 = y - l4; v1 = a1 * l3 + a2 * v3; v2 = l4 + a2 * l3 + a3 * v3; l3 = 2 * v1 - l3; l4 = 2 * v2 - l4; y = v2 + z;
        x[i] = y * e * ng;
      }
    }
    yield;
  }
  if (!B.length) { for (let c = 0; c < N; c += 8192) { addTo(o, i0, x, c, min(N, c + 8192), 1); yield; } return; }
  for (const b of B) { const [a1, a2, a3, bg] = b; let s1 = 0, s2 = 0; for (let c = 0; c < N; c += CHUNK) { const ce = min(N, c + CHUNK); for (let i = c; i < ce; i++) { const v3 = x[i] - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; o[i0 + i] += v1 * bg; } yield; } }
  const dry = p.dry ?? .35; if (dry) for (let c = 0; c < N; c += 8192) { addTo(o, i0, x, c, min(N, c + 8192), dry); yield; }
}

// Throats: n voices with their own pitch contour, sung through vowel formants that glide from vow to vow2.
const VOW = { a: [760, 1180, 2650, 3500], o: [480, 850, 2500, 3300], u: [330, 760, 2300, 3200], e: [560, 1750, 2550, 3500], i: [300, 2150, 2900, 3600], h: [640, 1350, 2500, 3400] };
function* gVoice(o, sr, r, t0, p) {
  const { n = 1, f = [150, 250], con = [.85, 1.15, .7], a = .04, h = .2, d = .12, sp = 0, vow = 'a', vow2 = vow, g = 1, br = .15, ro = .2, vd = .01, fq = 7, size = [.95, 1.1], hold = 0 } = p;
  const i0 = floor(t0 * sr), N = min(o.length - i0, ceil((sp + a + h + 7 * d) * sr)); if (N <= 0) return; const G = min(3, n), isr = 1 / sr;
  for (let q = 0; q < G; q++) {
    const x = new Float32Array(N);
    for (let v = q; v < n; v += G) {
      const f0 = f[0] * pow(f[1] / f[0], r.next()), s0 = floor(r.next() * sp * sr), lf = r.u(.8, 1.25), A = floor(a * sr * lf), H = hold ? N : floor(h * sr * lf), kd = exp(-1 / (d * lf * sr)), gn = r.u(.5, 1), rt = r.u(4.5, 6.5), pk = r.u(.2, .45), L = min(N - s0, A + H + ceil(6 * d * lf * sr)); let ph = r.next(), e = 0, jt = 0, seed = r.int(), sub = 0;
      for (let c = 0; c < L; c += CHUNK) {
        const ce = min(L, c + CHUNK);
        for (let s = c; s < ce; s += CTL) {
          const s1 = min(ce, s + CTL), u = min(1, s / max(1, A + (hold ? L : H) + d * sr)), cc = u < pk ? con[0] + (con[1] - con[0]) * smooth(0, pk, u) : con[1] + (con[2] - con[1]) * smooth(pk, 1, u);
          jt += (r.u(-1, 1) * .03 * (ro + .15) - jt) * .15; const inc = f0 * cc * (1 + vd * sin(TAU * rt * s * isr + v) + jt) * isr;
          for (let i = s; i < s1; i++) {
            ph += inc; if (ph >= 1) { ph -= 1; sub ^= 1; } let y = 2 * ph - 1; if (ph < inc) { const z = ph / inc; y -= z + z - z * z - 1; } else if (ph > 1 - inc) { const z = (ph - 1) / inc; y -= z * z + z + z + 1; }
            seed = Math.imul(seed, 1664525) + 1013904223 | 0; y = y * (sub ? 1 : 1 - ro) + seed * N32 * br * 2;
            if (i < A) e = (i + 1) / A; else if (i > A + H) e *= kd; x[s0 + i] += y * e * gn;
          }
        }
        yield;
      }
    }
    const V = VOW[vow.length > 1 ? vow[q % vow.length] : vow], V2 = VOW[vow2.length > 1 ? vow2[q % vow2.length] : vow2], z = r.u(size[0], size[1]), gg = [1, .7, .32, .18];
    for (let b = 0; b < 4; b++) {
      let s1 = 0, s2 = 0; const k = 1 / (fq * (1 + b * .4)), m = g * gg[b] * 1.6 * k / sqrt(n) * 3;
      for (let c = 0; c < N; c += CHUNK) {
        const ce = min(N, c + CHUNK), u = smooth(0, .7, c / N), w = tan(PI * min((V[b] + (V2[b] - V[b]) * u) * z, sr * .45) / sr), a1 = 1 / (1 + w * (w + k)), a2 = w * a1, a3 = w * a2;
        for (let i = c; i < ce; i++) { const v3 = x[i] - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; o[i0 + i] += v1 * m; }
        yield;
      }
    }
  }
}

// Plucked string (delay line with a damping average).
function* gPluck(o, sr, r, t0, { f = 220, d = 1, g = 1, br = .5 }) {
  const L = sr / f - .5, n = floor(L), fr = L - n, B = new Float32Array(n + 2), i0 = floor(t0 * sr), N = min(o.length - i0, ceil(6 * d * sr)); let lp = 0; for (let i = 0; i < n + 2; i++) { lp += (r.u(-1, 1) - lp) * br; B[i] = lp; }
  let m = 0; for (let i = 0; i < n + 2; i++) m += B[i]; m /= n + 2; for (let i = 0; i < n + 2; i++) B[i] -= m;
  const M = n + 2, dec = exp(-1 / (d * f)); let w = 0, z = 0;
  for (let c = 0; c < N; c += CHUNK) { const ce = min(N, c + CHUNK); for (let i = c; i < ce; i++) { let a = w - n; if (a < 0) a += M; let b = a - 1; if (b < 0) b += M; const y = B[a] * (1 - fr) + B[b] * fr, v = (y * .5 + z * .5) * dec; z = y; B[w] = v; if (++w >= M) w = 0; o[i0 + i] += y * g * 2; } yield; }
}

// Whole-buffer processes.
function* pSat(o, k) { let m = 1e-9; for (let i = 0; i < o.length; i++) { const v = abs(o[i]); if (v > m) m = v; } yield; const s = k / m; for (let c = 0; c < o.length; c += CHUNK * 2) { const ce = min(o.length, c + CHUNK * 2); for (let i = c; i < ce; i++) { const x = clamp(o[i] * s, -3, 3), y = x * x; o[i] = x * (27 + y) / (27 + 9 * y); } yield; } }
function* pFilt(o, sr, t, f, q = .7) {
  const w = tan(PI * min(f, sr * .45) / sr), k = 1 / q, a1 = 1 / (1 + w * (w + k)), a2 = w * a1, a3 = w * a2; let s1 = 0, s2 = 0;
  for (let c = 0; c < o.length; c += CHUNK) { const ce = min(o.length, c + CHUNK); for (let i = c; i < ce; i++) { const x = o[i], v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; o[i] = t === 'lp' ? v2 : t === 'bp' ? v1 * k : t === 'pk' ? x + v1 * k * 1.2 : x - k * v1 - v2; } yield; }
}
// Diffuse tail: two allpasses into a four-line feedback network with damping.
function* pVerb(o, sr, { size = 1, t = 1, damp = .4, mix = .3, pre = .01 }) {
  const mk = s => new Float32Array(max(8, floor(s * size * sr))), D = [mk(.0297), mk(.0371), mk(.0411), mk(.0533)], G = D.map(x => pow(.001, x.length / sr / t)), P = new Float32Array(max(1, floor(pre * sr))), Q1 = mk(.0071), Q2 = mk(.0113), [d0, d1, d2, d3] = D, [g0, g1, g2, g3] = G;
  let i0 = 0, i1 = 0, i2 = 0, i3 = 0, ip = 0, q1 = 0, q2 = 0, a = 0, b = 0, c = 0, d = 0; const k = 1 - damp;
  for (let s = 0; s < o.length; s += CHUNK) {
    const e = min(o.length, s + CHUNK);
    for (let i = s; i < e; i++) {
      let x = P[ip]; P[ip] = o[i]; if (++ip >= P.length) ip = 0;
      let y = Q1[q1], v = x + y * .6; Q1[q1] = v; if (++q1 >= Q1.length) q1 = 0; x = y - v * .6; y = Q2[q2]; v = x + y * .6; Q2[q2] = v; if (++q2 >= Q2.length) q2 = 0; x = (y - v * .6) * .5;
      a += (d0[i0] * g0 - a) * k; b += (d1[i1] * g1 - b) * k; c += (d2[i2] * g2 - c) * k; d += (d3[i3] * g3 - d) * k;
      const p = a + b, q = a - b, m = c + d, n = c - d; d0[i0] = x + (p + m) * .5; d1[i1] = x + (q + n) * .5; d2[i2] = x + (p - m) * .5; d3[i3] = x + (q - n) * .5;
      if (++i0 >= d0.length) i0 = 0; if (++i1 >= d1.length) i1 = 0; if (++i2 >= d2.length) i2 = 0; if (++i3 >= d3.length) i3 = 0;
      o[i] += (a + c - b * .7 + d * .7) * mix * 1.6;
    }
    yield;
  }
}

// Layer constructors used by the recipes.
const Ns = (t, p) => (o, sr, r) => gNoise(o, sr, r, t, p), Tn = (t, p) => (o, sr, r) => gTone(o, sr, r, t, p), Md = (t, p) => (o, sr, r) => gModes(o, sr, r, t, p), Gr = (t, p) => (o, sr, r) => gGrains(o, sr, r, t, p), En = (t, p) => (o, sr, r) => gEns(o, sr, r, t, p), Vc = (t, p) => (o, sr, r) => gVoice(o, sr, r, t, p), Pk = (t, p) => (o, sr, r) => gPluck(o, sr, r, t, p);
const Sat = k => o => pSat(o, k), Fl = (t, f, q) => (o, sr) => pFilt(o, sr, t, f, q), Vb = p => (o, sr) => pVerb(o, sr, p), Rev = () => function* (o) { o.reverse(); };

// ───────────────────────────── 2. recipes ─────────────────────────────
const SR = 32000, HI = 44100;
const RECIPES = {}, S = (id, len, n, make, opt = {}) => { RECIPES[id] = { id, len, n, make, sr: SR, ch: 1, pk: .9, ...opt }; };
const METAL = [1, 1.483, 2.076, 2.741, 3.36, 4.22, 5.43, 6.79], PLATE = [1, 1.72, 2.31, 3.14, 4.05, 5.2], WOOD = [1, 2.42, 4.1, 6.3], GLASS = [1, 2.32, 4.25, 6.63], STONE = [1, 1.87, 2.6, 3.9], BELL = [.5, 1, 1.19, 1.5, 2, 2.74, 3.76, 5.1];

// — weapons —
S('shot0', 0.5, 5, r => { const p = r.u(.88, 1.14); return [
  Ns(0, { t: 'hp', f: 2600 * p, d: .007, g: .9 }), Ns(0, { t: 'bp', f: 1700 * p, f1: 700, ft: .03, q: .8, d: .04, g: .95 }), Tn(0, { f: 260 * p, f1: 85, ft: .014, d: .034, g: .7 }),
  Md(.004, { f: 1250 * p, k: PLATE, d: .018, g: .22 }), Ns(.012, { f: 3000, f1: 420, ft: .07, d: .1, g: .2 }), Sat(1.9), Fl('hp', 60), Vb({ size: 1.3, t: .55, damp: .5, mix: .2, pre: .018 })]; });
S('shot1', 0.8, 4, r => { const p = r.u(.9, 1.12); return [
  Ns(0, { t: 'hp', f: 1900, d: .006, g: .7 }), Ns(0, { f: 4600 * p, f1: 900, ft: .04, d: .055, g: 1.1 }), Ns(0, { t: 'bp', f: 750 * p, f1: 420, ft: .05, q: .8, d: .08, g: .6 }), Tn(0, { f: 180 * p, f1: 62, ft: .024, d: .07, g: .85 }), Tn(0, { f: 410 * p, f1: 120, ft: .012, d: .03, g: .5 }),
  Md(.012, { f: 430 * p, k: METAL, d: .06, g: .3, ex: .003 }), Md(.075, { f: 980 * p, k: PLATE, d: .02, g: .2 }), Sat(2.6), Fl('hp', 52), Vb({ size: 1.6, t: .8, damp: .55, mix: .22, pre: .02 })]; });
S('shot2', 0.5, 4, r => { const p = r.u(.88, 1.16); return [
  Tn(0, { f: 1900 * p, f1: 210 * p, ft: .045, d: .075, g: .55, fm: 1.51, fi: 3.2, fd: .05 }), Tn(0, { f: 960 * p, f1: 130, ft: .05, d: .09, g: .45, fm: 2.01, fi: 2, fd: .03 }),
  Ns(0, { t: 'bp', f: 4200 * p, f1: 700, ft: .05, q: 1.6, d: .05, g: .4 }), Tn(0, { f: 150, f1: 58, ft: .02, d: .05, g: .7 }), Ns(.03, { t: 'bp', f: 2400, f1: 900, ft: .15, q: 2, d: .1, g: .09, fl: .7, fr: 60 }), Fl('lp', 6800), Sat(1.4), Vb({ size: 1.1, t: .5, damp: .35, mix: .2 })]; });
S('shot3', 0.85, 3, r => { const p = r.u(.9, 1.15), L = [Ns(0, { t: 'hp', f: 1400, d: .012, g: 1 }), Tn(0, { f: 140, f1: 48, ft: .03, d: .07, g: .8 })];
  let t = 0; for (let i = 0; i < 9; i++) { const g = r.u(.25, .8) * exp(-t * 3.2); L.push(Ns(t, { t: 'bp', f: r.u(1400, 5200) * p, f1: r.u(500, 1600), ft: .02, q: 1.1, d: r.u(.008, .028), g })); t += r.u(.015, .075); }
  L.push(Ns(0, { t: 'bp', f: 2300 * p, q: .9, d: .16, g: .3, fl: 1, fr: 110 }), Tn(0, { w: 'saw', f: 98 * p, d: .15, g: .16, jt: .25, am: 49, ad: 1 }), Gr(0, { dur: .6, n: 70, f: [2500, 8500], d: [.0006, .003], g: .6, sh: 1.7 }), Fl('lp', 8500), Sat(1.8), Vb({ size: 1.4, t: .7, mix: .24 })); return L; });
S('shot4', 0.75, 3, r => { const p = r.u(.9, 1.12); return [
  Tn(0, { f: 620 * p, f1: 82, ft: .05, d: .15, g: .8, fm: .5, fi: 2.4, fd: .09 }), Tn(.004, { f: 310 * p, f1: 60, ft: .08, d: .16, g: .6, vr: 27, vd: .1 }), Ns(0, { t: 'bp', f: 2300 * p, f1: 260, ft: .07, q: 1.9, d: .11, g: .5 }),
  Ns(.02, { t: 'hp', f: 3400, d: .13, g: .1, fl: .8, fr: 45 }), Ns(0, { f: 700, d: .02, g: .6 }), Sat(1.7), Vb({ size: 1.3, t: .7, damp: .45, mix: .25 })]; });
S('shot5', 1.7, 3, r => { const p = r.u(.9, 1.1); return [
  Ns(0, { t: 'hp', f: 1500, d: .01, g: .9 }), Ns(0, { f: 6400 * p, f1: 620, ft: .08, d: .15, g: 1.35 }), Ns(.004, { t: 'bp', f: 900 * p, f1: 330, ft: .1, q: .7, d: .2, g: .75 }), Tn(0, { f: 160 * p, f1: 43, ft: .045, d: .2, g: 1.15 }), Tn(0, { f: 330 * p, f1: 78, ft: .03, d: .09, g: .7 }),
  Md(.03, { f: 290 * p, k: METAL, d: .16, g: .22, ex: .006 }), Ns(.05, { f: 900, f1: 150, ft: .3, d: .42, g: .2, fl: .5, fr: 9 }), Sat(3.6), Vb({ size: 2.4, t: 1.5, damp: .62, mix: .34, pre: .03 })]; });
S('shot6', 2.5, 2, r => { const p = r.u(.9, 1.1); return [
  Ns(0, { t: 'hp', f: 1100, d: .014, g: .7 }), Ns(0, { f: 4600 * p, f1: 380, ft: .12, d: .22, g: 1.3 }), Ns(.006, { t: 'bp', f: 560 * p, f1: 240, ft: .15, q: .7, d: .32, g: .75 }), Tn(0, { f: 122 * p, f1: 34, ft: .07, d: .34, g: 1.35 }), Tn(0, { f: 240 * p, f1: 60, ft: .05, d: .15, g: .8 }), Ns(.09, { f: 1500, f1: 130, ft: .12, d: .3, g: .5 }),
  Md(.22, { f: 180 * p, k: PLATE, d: .2, g: .3, ex: .008 }), Ns(.1, { f: 500, f1: 90, ft: .5, d: .75, g: .28, fl: .6, fr: 6 }), Sat(3.8), Vb({ size: 3, t: 2.1, damp: .7, mix: .36, pre: .05 })]; });
S('shot7', 1.6, 3, r => { const p = r.u(.88, 1.12); return [
  Ns(0, { f: 1800, f1: 300, ft: .03, d: .05, g: .9 }), Tn(0, { f: 130, f1: 48, ft: .04, d: .1, g: .8 }), Ns(.02, { t: 'bp', f: 480 * p, f1: 2100 * p, ft: .35, q: .8, a: .05, h: .12, d: .33, g: .6, fl: .55, fr: 32 }),
  Ns(.02, { f: 380, f1: 170, ft: .5, a: .04, h: .2, d: .3, g: .55, fl: .6, fr: 20 }), Ns(.03, { t: 'hp', f: 3800, a: .06, d: .3, g: .16, fl: .6, fr: 50 }), Sat(2), Vb({ size: 1.8, t: 1, damp: .5, mix: .22 })]; });
S('shot8', 1.2, 3, r => { const p = r.u(.85, 1.15); return [
  Ns(0, { f: 1100 * p, f1: 420, fe: 1, a: .07, h: .42, d: .15, g: .7, fl: .6, fr: 17 }), Ns(0, { t: 'bp', f: 260 * p, q: 1.1, a: .05, h: .45, d: .16, g: .6, fl: .7, fr: 11 }), Ns(.02, { t: 'hp', f: 2800, a: .06, h: .35, d: .16, g: .15, fl: .8, fr: 38 }),
  Gr(.05, { dur: .9, n: 60, f: [600, 3500], d: [.001, .005], g: .45, pw: 3 }), Tn(0, { f: 95, f1: 55, ft: .05, a: .02, d: .12, g: .5 }), Sat(1.7), Vb({ size: 1.1, t: .5, damp: .6, mix: .14 })]; });
S('shot9', 0.4, 4, r => { const p = r.u(.88, 1.16), L = [Ns(0, { t: 'bp', f: 2600 * p, f1: 5200, ft: .04, q: 1.3, a: .004, d: .03, g: .5 }), Tn(0, { f: 420, f1: 150, ft: .012, d: .02, g: .45 })];
  for (let i = 0; i < 4; i++) L.push(Md(i * r.u(.014, .03), { f: r.u(1500, 2900) * p, k: GLASS, d: .035, g: .42, ex: .0006 })); L.push(Fl('lp', 9000), Vb({ size: .8, t: .4, mix: .16 })); return L; }, { sr: HI });
S('shot10', 0.8, 3, r => { const p = r.u(.85, 1.15); return [
  Tn(0, { f: 130 * p, f1: 330 * p, ft: .05, a: .006, d: .06, g: .8, fm: .5, fi: 1.4, fd: .08 }), Tn(.07, { f: 380 * p, f1: 85, ft: .06, a: .01, d: .1, g: .7, vr: 19, vd: .12 }), Ns(0, { t: 'bp', f: 520 * p, f1: 1500, ft: .08, q: 3, a: .01, d: .07, g: .5 }),
  Ns(.08, { t: 'bp', f: 2100, f1: 600, ft: .1, q: 1.4, a: .02, d: .12, g: .16, fl: .8, fr: 40 }), Gr(.06, { dur: .5, n: 16, f: [350, 1300], d: [.008, .022], g: .3, bend: .35 }), Ns(0, { f: 400, d: .02, g: .6 }), Sat(1.3), Vb({ size: 1.2, t: .6, damp: .55, mix: .2 })]; });
S('shot11', 2.6, 2, r => { const p = r.u(.95, 1.06); return [
  Ns(0, { t: 'hp', f: 1200, d: .02, g: .8 }), Tn(0, { f: 190, f1: 41, ft: .06, d: .3, g: 1.1 }), En(0, { f: 55 * p, n: 7, det: 22, vr: 6.5, vd: .006, a: .03, h: 1.25, d: .22, g: 1.5, c0: 260, c1: 2100 }), En(0, { f: 164.8 * p, n: 4, det: 16, vr: 9, vd: .01, a: .05, h: 1.15, d: .2, g: .6, c0: 300, c1: 3000 }),
  Ns(0, { t: 'bp', f: 1500, f1: 900, ft: .8, q: .7, a: .02, h: 1.2, d: .22, g: .42, fl: .5, fr: 34 }), Ns(0, { f: 160, a: .03, h: 1.2, d: .3, g: .55, fl: .4, fr: 16 }), Gr(0, { dur: 1.7, n: 130, f: [1800, 6500], d: [.001, .003], g: .28, fade: .5 }), Fl('lp', 7000), Sat(2.1), Vb({ size: 2.2, t: 1.4, damp: .45, mix: .28 })]; });
S('shot12', 0.45, 3, r => { const p = r.u(.88, 1.14); return [
  Ns(0, { t: 'bp', f: 1500 * p, f1: 420, fe: 1, q: 1.5, a: .075, d: .06, g: .5, up: 1.6 }), Ns(.02, { t: 'bp', f: 3400 * p, f1: 900, fe: 1, q: 1.2, a: .06, d: .035, g: .16, up: 2 }), Md(.06, { f: 230 * p, k: WOOD, d: .02, g: .35 }), Ns(.055, { f: 500, d: .02, g: .25 }), Tn(.07, { f: 88 * p, d: .07, g: .16, vr: 31, vd: .08 }), Vb({ size: 1, t: .35, mix: .12 })]; });
S('shot13', 1.05, 3, r => { const p = r.u(.9, 1.12); return [
  Ns(0, { f: 2400, f1: 300, ft: .03, d: .045, g: .9 }), Tn(0, { f: 210 * p, f1: 58, ft: .025, d: .08, g: 1 }), Md(0, { f: 520 * p, k: METAL, d: .1, g: .36, ex: .003 }), Ns(.02, { t: 'hp', f: 2600, a: .01, d: .09, g: .22 }), Ns(.03, { t: 'bp', f: 1100, f1: 2000, ft: .2, q: 2, a: .04, d: .12, g: .22 }),
  Gr(.1, { dur: .75, n: 46, f: [1400, 4200], d: [.004, .014], g: .3, pw: 1.3, sh: 1.2 }), Sat(1.7), Vb({ size: 1.4, t: .7, mix: .2 })]; });
S('shot14', 1.5, 2, r => { const p = r.u(.9, 1.12); return [
  Ns(0, { t: 'hp', f: 2200, d: .012, g: 1.1 }), Tn(0, { f: 2600 * p, f1: 170, ft: .03, d: .07, g: .5, fm: 1.41, fi: 2.5, fd: .06 }), Tn(0, { f: 210, f1: 55, ft: .03, d: .12, g: .9 }), Md(.002, { f: 610 * p, k: METAL, d: .24, g: .34, beat: 5 }),
  Ns(.015, { t: 'bp', f: 3400, f1: 380, ft: .16, q: 1.1, d: .28, g: .32, fl: .5, fr: 40 }), Ns(0, { f: 4000, f1: 420, ft: .1, d: .15, g: .8 }), Sat(2.6), Vb({ size: 2.2, t: 1.3, damp: .45, mix: .32, pre: .03 })]; });

// — explosions —
S('boom1', 1.25, 4, r => { const p = r.u(.88, 1.14); return [
  Ns(0, { t: 'hp', f: 1700, d: .008, g: .9 }), Ns(0, { f: 5600 * p, f1: 700, ft: .07, d: .12, g: 1.25 }), Tn(0, { f: 175 * p, f1: 54, ft: .035, d: .11, g: .9 }), Ns(.02, { t: 'bp', f: 900, f1: 260, ft: .1, q: .8, d: .22, g: .3, fl: .5, fr: 14 }),
  Gr(.05, { dur: .85, n: 50, f: [700, 4500], d: [.001, .006], g: .38, sh: 1.6, pw: 2.5 }), Sat(3), Vb({ size: 1.8, t: 1, damp: .6, mix: .28, pre: .02 })]; });
S('boom2', 1.9, 3, r => { const p = r.u(.88, 1.12); return [
  Ns(0, { t: 'hp', f: 1300, d: .012, g: .8 }), Ns(0, { f: 5200 * p, f1: 480, ft: .11, d: .2, g: 1.35 }), Ns(.006, { t: 'bp', f: 700 * p, f1: 260, ft: .15, q: .7, d: .26, g: .7 }), Tn(0, { f: 140 * p, f1: 41, ft: .05, d: .23, g: 1.15 }), Tn(0, { f: 300, f1: 75, ft: .03, d: .08, g: .6 }), Ns(.03, { f: 1100, f1: 150, ft: .3, d: .45, g: .32, fl: .6, fr: 11 }),
  Gr(.08, { dur: 1.5, n: 80, f: [450, 3600], d: [.0015, .009], g: .34, sh: 1.5, pw: 2.5 }), Sat(3.6), Vb({ size: 2.4, t: 1.5, damp: .66, mix: .32, pre: .03 })]; });
S('boom3', 3.0, 3, r => { const p = r.u(.88, 1.12); return [
  Ns(0, { t: 'hp', f: 1100, d: .016, g: .8 }), Ns(0, { f: 4800 * p, f1: 330, ft: .16, d: .3, g: 1.4 }), Ns(.01, { t: 'bp', f: 520 * p, f1: 210, ft: .2, q: .7, d: .42, g: .75 }), Tn(0, { f: 120 * p, f1: 33, ft: .08, d: .42, g: 1.35 }), Tn(0, { f: 260, f1: 60, ft: .05, d: .13, g: .7 }), Ns(.12, { f: 1600, f1: 130, ft: .2, d: .3, g: .55 }), Ns(.05, { f: 700, f1: 95, ft: .6, a: .05, d: .85, g: .4, fl: .65, fr: 8 }),
  Gr(.25, { dur: 2.5, n: 120, f: [300, 2800], d: [.002, .012], g: .32, sh: 1.4, pw: 2.5 }), Sat(3.8), Vb({ size: 3.2, t: 2.3, damp: .72, mix: .36, pre: .05 })]; });
S('boom4', 5, 2, r => { const L = [
  Ns(0, { t: 'hp', f: 900, d: .025, g: .8 }), Ns(0, { f: 4200, f1: 260, ft: .28, d: .55, g: 1.5 }), Ns(.02, { t: 'bp', f: 430, f1: 190, ft: .4, q: .7, d: .8, g: .7 }), Tn(0, { f: 104, f1: 29, ft: .15, d: .85, g: 1.4 }), Tn(0, { f: 210, f1: 48, ft: .08, d: .25, g: .8 }), Ns(.1, { f: 520, f1: 80, ft: 1, a: .1, h: .4, d: 1.3, g: .55, fl: .7, fr: 7 })];
  let t = .35; for (let i = 0; i < 5; i++) { const p = r.u(.7, 1.3), g = r.u(.35, .8) * exp(-i * .22); L.push(Ns(t, { f: 2600 * p, f1: 150, ft: .1, d: .24, g }), Tn(t, { f: 125 * p, f1: 32, ft: .07, d: .3, g: g * 1.4 })); t += r.u(.25, .7); }
  L.push(Md(.5, { f: 92, k: PLATE, d: .9, g: .4, ex: .02, beat: 2 }), Gr(.4, { dur: 4.6, n: 220, f: [220, 2600], d: [.002, .016], g: .34, sh: 1.3, pw: 2.5 }), Sat(3.4), Vb({ size: 3.8, t: 3.2, damp: .74, mix: .4, pre: .06 })); return L; });

// — melee and bodies —
S('clash', 0.6, 8, (r, v) => { const f = [1080, 1390, 1710, 1230, 2050, 1560, 960, 1840][v % 8] * r.u(.96, 1.05), two = v % 3 === 1, L = [
  Ns(0, { t: 'hp', f: 3200, d: .004, g: .7 }), Md(0, { f, k: METAL, d: r.u(.08, .16), dk: .45, g: .9, ex: .0009, beat: r.u(4, 13), tilt: .22 }), Md(0, { f: f * .31, k: PLATE, d: .025, g: .35, ex: .002 }), Tn(0, { f: 280, f1: 120, ft: .015, d: .022, g: .35 })];
  if (two) L.push(Md(.09, { f: f * 1.19, k: METAL, d: .07, g: .5, ex: .0008, tilt: .25 })); if (v % 4 === 2) L.push(Ns(.03, { t: 'bp', f: f * 2.2, f1: f * 3.6, ft: .12, q: 5, a: .03, d: .06, g: .24, fl: .7, fr: 70 }));
  L.push(Fl('lp', 9500), Sat(1.3), Vb({ size: 1, t: .5, damp: .3, mix: .16 })); return L; });
S('clashBig', 1.3, 4, r => { const f = r.u(330, 520); return [
  Ns(0, { t: 'hp', f: 2000, d: .007, g: .6 }), Md(0, { f, k: METAL, d: .34, dk: .7, g: .9, ex: .002, beat: r.u(3, 7), tilt: .2 }), Md(.004, { f: f * 2.7, k: METAL, d: .16, g: .35, ex: .001 }), Tn(0, { f: 175, f1: 60, ft: .03, d: .09, g: .75 }), Ns(0, { f: 2600, f1: 500, ft: .03, d: .06, g: .7 }), Ns(.05, { t: 'bp', f: 1700, f1: 2900, ft: .2, q: 4, a: .05, d: .1, g: .15, fl: .8, fr: 55 }), Fl('lp', 8500), Sat(1.9), Vb({ size: 1.8, t: 1, damp: .4, mix: .22 })]; });
S('block', 0.5, 4, r => { const f = r.u(340, 540); return [Ns(0, { f: 3600, f1: 700, ft: .015, d: .022, g: .8 }), Md(0, { f, k: PLATE, d: .055, dk: .6, g: .9, ex: .002 }), Md(0, { f: f * .52, k: WOOD, d: .04, g: .6, ex: .003 }), Tn(0, { f: 190, f1: 78, ft: .02, d: .05, g: .8 }), Gr(.02, { dur: .2, n: 8, f: [900, 2600], d: [.002, .008], g: .2 }), Sat(1.8), Vb({ size: 1.1, t: .45, mix: .15 })]; });
S('flesh', 0.32, 4, r => { const p = r.u(.85, 1.18); return [Ns(0, { f: 1500 * p, f1: 260, ft: .02, d: .032, g: .8 }), Tn(0, { f: 150 * p, f1: 62, ft: .02, d: .05, g: .9 }), Ns(.012, { t: 'bp', f: 1100 * p, f1: 480, ft: .03, q: 2.5, a: .008, d: .03, g: .32, fl: .9, fr: 90 }), Gr(.02, { dur: .12, n: 7, f: [350, 1100], d: [.004, .01], g: .25, bend: .3 }), Sat(1.5), Vb({ size: .8, t: .25, mix: .08 })]; });
S('step', 0.8, 4, r => { const p = r.u(.9, 1.12); return [
  Tn(.05, { f: 120 * p, f1: 44, ft: .035, d: .1, g: 1.1 }), Ns(.05, { f: 2000, f1: 320, ft: .05, d: .08, g: .95 }), Md(.052, { f: 240 * p, k: PLATE, d: .07, g: .4, ex: .004 }), Gr(.07, { dur: .35, n: 22, f: [400, 2200], d: [.0015, .006], g: .22, sh: 1.4 }),
  Tn(0, { w: 'saw', f: 160 * p, f1: 260 * p, ft: .1, a: .03, h: .03, d: .02, g: .05 }), Ns(.18, { t: 'bp', f: 1900 * p, f1: 900, ft: .15, q: 3, a: .04, d: .08, g: .13 }), Tn(.2, { w: 'saw', f: 300 * p, f1: 190 * p, ft: .1, a: .04, h: .12, d: .05, g: .06, fm: 0 }), Sat(2), Vb({ size: 1.4, t: .6, damp: .6, mix: .18 })]; });
S('stepBig', 2.1, 3, r => { const p = r.u(.9, 1.1); return [
  Tn(.02, { f: 96 * p, f1: 30, ft: .08, d: .3, g: 1.35 }), Tn(.02, { f: 210, f1: 84, ft: .05, d: .16, g: .9 }), Ns(.02, { f: 2200, f1: 240, ft: .1, d: .22, g: 1.25 }), Md(.05, { f: 105 * p, k: PLATE, d: .4, dk: .8, g: .5, ex: .01, beat: 3 }), Gr(.1, { dur: 1.5, n: 80, f: [250, 2200], d: [.002, .011], g: .3, sh: 1.6, pw: 2.2 }),
  Ns(.12, { f: 500, f1: 110, ft: .4, d: .45, g: .28, fl: .5, fr: 9 }), Tn(.55, { w: 'saw', f: 74 * p, f1: 58 * p, ft: .4, a: .25, h: .15, d: .18, g: .13, jt: .05 }), Ns(.6, { t: 'bp', f: 420 * p, f1: 300, ft: .4, q: 6, a: .2, d: .22, g: .2, fl: .6, fr: 13 }), Sat(3), Vb({ size: 2.8, t: 1.7, damp: .68, mix: .3, pre: .03 })]; });
S('engine', 2.0, 2, r => { const p = r.u(.9, 1.12), L = [
  En(0, { f: 31 * p, n: 3, det: 25, vr: 3, vd: .02, a: .7, h: .35, d: .3, g: 1.6, c0: 120, c1: 620, body: [[95, 2, 1], [210, 2.5, .8], [480, 3, .35]] }), Tn(0, { w: 'saw', f: 62 * p, a: .7, h: .3, d: .3, g: .3, jt: .04, am: 15.5 * p, ad: .7 }), Ns(0, { f: 480, a: .7, h: .3, d: .3, g: .32, fl: .8, fr: 31 }), Ns(0, { t: 'bp', f: 1500, q: 1.2, a: .8, h: .2, d: .24, g: .06, fl: .5, fr: 20 })];
  let t = r.u(0, .08); while (t < 1.9) { const e = smooth(0, .8, t) * (1 - smooth(1.1, 2, t)); L.push(Md(t, { f: r.u(520, 700) * p, k: [1, 1.9, 2.8], d: .012, g: .17 * e, ex: .003 })); t += r.j(.085, .12); }
  L.push(Sat(1.6), Fl('lp', 4200), Vb({ size: 1.6, t: .5, damp: .7, mix: .12 })); return L; });
S('wing', 0.7, 3, r => { const p = r.u(.88, 1.12); return [0, .34].flatMap((t, i) => [Ns(t, { f: 900 * p, f1: 190, fe: 1, a: .09, d: .07, g: .7 - i * .2, up: 1.7, x2: 1 }), Ns(t + .03, { t: 'bp', f: 1700 * p, f1: 500, fe: 1, q: .9, a: .06, d: .05, g: .16, fl: .7, fr: 60 }), Tn(t + .06, { f: 85, f1: 45, ft: .05, a: .02, d: .06, g: .5 - i * .15 })]).concat([Vb({ size: 1.2, t: .4, damp: .6, mix: .12 })]); });
S('scream', 0.75, 6, (r, v) => { const lo = [130, 175, 215, 150, 250, 120, 190][v % 7], [a, b] = [['h', 'a'], ['e', 'a'], ['a', 'o'], ['o', 'a'], ['a', 'e'], ['o', 'o'], ['i', 'a']][v % 7]; return [
  Vc(0, { n: 1 + v % 2, f: [lo, lo * 1.12], con: [r.u(.75, .95), r.u(1.15, 1.4), r.u(.6, .9)], a: .025, h: r.u(.12, .28), d: .07, sp: .03, vow: a, vow2: b, br: .3, ro: .45, vd: .015, fq: 5.5, g: 1, size: [.92, 1.14] }), Ns(0, { t: 'bp', f: 1500, q: .8, a: .03, h: .1, d: .06, g: .035 }), Sat(1.8), Fl('lp', 5200), Vb({ size: 1.6, t: .7, mix: .24, pre: .02 })]; });
S('cheer', 2.7, 2, r => [
  Vc(0, { n: 21, f: [105, 330], con: [.82, 1.16, .84], a: .22, h: .75, d: .32, sp: .5, vow: 'aoh', vow2: 'eaa', br: .3, ro: .35, vd: .02, fq: 4.5, g: 1, size: [.9, 1.15] }), Ns(0, { t: 'bp', f: 1050, q: .8, a: .4, h: .7, d: .35, g: .1, fl: .4, fr: 9 }), Ns(0, { t: 'bp', f: 420, q: 1, a: .3, h: .8, d: .35, g: .08, fl: .4, fr: 7 }), Fl('lp', 6000), Vb({ size: 2.2, t: 1.4, damp: .5, mix: .32 })]);
S('horn', 2.4, 2, (r, v) => { const f = [98, 110, 87.3][v % 3]; return [
  En(0, { f, n: 2, det: 7, vr: 4.6, vd: .005, a: .16, h: 1.15, d: .2, g: 1, c0: 220, c1: 2500, over: .5, up: 1.3, br: .05, brf: 900, body: [[330, 1.6, .9], [620, 2, .7], [1250, 2.5, .35]], dry: .6 }), En(.03, { f: f * 1.5, n: 2, det: 9, vr: 4.9, vd: .006, a: .24, h: 1, d: .18, g: .6, c0: 200, c1: 2600, up: 1.4, body: [[520, 1.6, .8], [900, 2, .5]] }),
  En(.02, { f: f / 2, n: 2, det: 6, vr: 4, vd: .003, a: .2, h: 1.1, d: .22, g: .6, c0: 150, c1: 800 }), Ns(0, { t: 'bp', f: 700, q: 1.5, a: .05, d: .06, g: .06 }), Sat(1.6), Vb({ size: 2.6, t: 1.8, damp: .5, mix: .32, pre: .03 })]; });

// — masonry, trees, weather —
S('crumble', 1.5, 3, r => [Ns(0, { f: 900, f1: 180, ft: .2, d: .28, g: .6, fl: .6, fr: 14 }), Tn(0, { f: 110, f1: 50, ft: .06, d: .12, g: .7 }), Gr(0, { dur: 1.3, n: 55, f: [180, 900], d: [.006, .022], g: .6, sh: 1.5, pw: 2 }), Gr(0, { dur: 1.5, n: 110, f: [900, 4200], d: [.001, .005], g: .35, sh: 1.4, pw: 2 }), Md(.02, { f: r.u(170, 260), k: STONE, d: .04, g: .5, ex: .006 }), Md(r.u(.2, .5), { f: r.u(220, 330), k: STONE, d: .03, g: .4, ex: .005 }), Sat(1.8), Vb({ size: 1.6, t: .8, damp: .6, mix: .2 })]);
S('collapse', 4.4, 2, r => { const L = [Md(0, { f: 140, k: STONE, d: .08, g: .8, ex: .01 }), Ns(0, { t: 'hp', f: 1200, d: .02, g: .4 }), Ns(.1, { f: 700, f1: 160, ft: 1.2, a: .9, h: .5, d: .7, g: .7, fl: .5, fr: 11 }), Ns(.1, { f: 110, a: .8, h: .8, d: .7, g: .8, fl: .5, fr: 6, x2: 1 }), Gr(.05, { dur: 1.5, n: 70, f: [140, 700], d: [.008, .03], g: .6, sh: .6, fade: 0 }), Gr(1.2, { dur: 3, n: 190, f: [160, 1600], d: [.003, .02], g: .6, sh: 1.7, pw: 2 }), Gr(.6, { dur: 3.4, n: 260, f: [900, 4600], d: [.001, .005], g: .3, sh: 1.3 }), Ns(1.6, { t: 'bp', f: 1900, f1: 900, ft: 1, q: .7, a: .5, d: .8, g: .13 })];
  for (const t of [1.15, 1.5, 2.05]) L.push(Tn(t + r.u(-.08, .08), { f: 105, f1: 31, ft: .08, d: .28, g: r.u(1, 1.6) }), Ns(t, { f: 1900, f1: 160, ft: .1, d: .2, g: .8 })); L.push(Sat(2.8), Vb({ size: 2.8, t: 1.8, damp: .68, mix: .26 })); return L; });
S('tree', 2.4, 2, r => { const L = [], p = r.u(.88, 1.12); let t = 0, dt = .06; while (t < .85) { L.push(Md(t, { f: r.u(320, 420) * p, k: WOOD, d: .016, g: .14 + t * .4, ex: .002 })); t += dt * r.u(.6, 1.4); dt = max(.016, dt * .955); }
  for (const c of [.5, .82, .95]) L.push(Ns(c, { f: 4500, f1: 700, ft: .012, d: .02, g: .8 }), Md(c, { f: 480 * p, k: WOOD, d: .03, g: .7, ex: .003 })); L.push(Ns(.7, { t: 'bp', f: 2600, f1: 1100, fe: 1, q: .7, a: .75, d: .16, g: .3, up: 2, fl: .5, fr: 24 }), Ns(1.5, { f: 1100, f1: 160, ft: .05, d: .11, g: 1 }), Tn(1.5, { f: 105, f1: 46, ft: .05, d: .13, g: 1.1 }), Gr(1.5, { dur: .8, n: 80, f: [900, 4500], d: [.001, .005], g: .35, sh: 1.8 }), Sat(1.7), Vb({ size: 1.8, t: .8, damp: .5, mix: .18 })); return L; });
S('quake', 3.7, 1, r => [Ns(0, { f: 130, a: .5, h: 1.3, d: .65, g: .9, fl: .65, fr: 8, x2: 1 }), Ns(0, { f: 420, f1: 260, ft: 1, a: .6, h: 1, d: .6, g: .42, fl: .8, fr: 12 }), Tn(0, { f: 46, f1: 31, ft: 1, a: .3, h: 1.4, d: .6, g: .7, jt: .2, am: 5.5, ad: .5 }), Gr(.2, { dur: 3, n: 150, f: [130, 900], d: [.006, .025], g: .5, pw: 2, sh: 1, fade: .6 }), Gr(.3, { dur: 3, n: 140, f: [900, 3000], d: [.001, .005], g: .2 }), Tn(0, { f: 95, f1: 34, ft: .1, d: .4, g: 1.2 }), Sat(2.6), Vb({ size: 2.8, t: 1.5, damp: .7, mix: .25 })]);
S('thunder', 4.4, 2, r => { const L = [Ns(0, { t: 'hp', f: 900, d: .03, g: .7 }), Ns(0, { f: 5000, f1: 300, ft: .12, d: .2, g: 1 })]; let t = .05; for (let i = 0; i < 9; i++) { const g = r.u(.3, 1) * exp(-t * .55); L.push(Ns(t, { f: r.u(500, 1500) * exp(-t * .4), f1: r.u(70, 130), ft: .25, a: r.u(.01, .12), d: r.u(.18, .5), g })); t += r.u(.08, .55); }
  L.push(Ns(.1, { f: 120, a: .2, h: .7, d: 1, g: .7, fl: .7, fr: 5, x2: 1 }), Gr(0, { dur: .35, n: 60, f: [1500, 6000], d: [.0008, .003], g: .7, sh: 1.5 }), Sat(2.4), Vb({ size: 4, t: 3, damp: .7, mix: .4, pre: .06 })); return L; });
S('splash', 1.3, 2, r => [Ns(0, { t: 'bp', f: 700, f1: 2300, ft: .1, q: .7, a: .012, d: .13, g: .8, fl: .3, fr: 40 }), Ns(0, { f: 500, f1: 200, ft: .05, d: .06, g: .8 }), Tn(0, { f: 140, f1: 70, ft: .04, d: .06, g: .5 }), Ns(.1, { t: 'hp', f: 2600, a: .08, d: .2, g: .2, fl: .6, fr: 40 }), Gr(.12, { dur: 1, n: 85, f: [500, 2600], d: [.004, .016], g: .33, sh: 1.5, bend: .25 }), Sat(1.4), Vb({ size: 1.3, t: .6, mix: .16 })]);
S('whistle', 1.6, 2, r => { const p = r.u(.88, 1.12); return [Ns(0, { t: 'bp', f: 1650 * p, f1: 430 * p, ft: 1.1, q: 16, a: 1.05, d: .075, g: .5, up: 2, x2: 1 }), Ns(0, { t: 'bp', f: 3000 * p, f1: 700, ft: .8, q: 1.6, a: 1.05, d: .06, g: .2, up: 2.6, fl: .3, fr: 24 }), Tn(0, { f: 1630 * p, f1: 420 * p, ft: 1.1, a: 1.05, d: .06, g: .13, up: 2, jt: .02, vr: 11, vd: .008 }), Ns(.4, { f: 380, a: .9, d: .07, g: .3, up: 3 }), Vb({ size: 2, t: .8, mix: .2 })]; });

// — powers —
S('blink', 0.85, 2, r => { const p = r.u(.92, 1.1); return [Ns(0, { t: 'bp', f: 3800 * p, f1: 500, fe: 1, q: 2, a: .2, d: .012, g: .45, up: 3 }), Tn(0, { f: 190 * p, f1: 900 * p, ft: .16, a: .2, d: .01, g: .3, up: 3, fm: 1.5, fi: 2, fd: .4 }), Tn(.21, { f: 420 * p, f1: 62, ft: .025, d: .08, g: 1 }), Ns(.21, { f: 2400, f1: 300, ft: .03, d: .04, g: .7 }), Md(.21, { f: 1050 * p, k: GLASS, d: .13, g: .28, beat: 6 }), Vb({ size: 1.8, t: 1.1, mix: .3 })]; });
S('heal', 1.7, 1, r => { const f = 262 * r.u(.97, 1.03), L = [1, 1.5, 2, 2.25, 3].map((k, i) => Tn(i * .07, { f: f * k, a: .14, h: .2, d: .24, g: .3 / (1 + i * .4), vr: 4.8, vd: .004, fm: 1, fi: .5, fd: .4 })); L.push(Vc(0, { n: 4, f: [f * .996, f * 1.004], con: [1, 1, 1], a: .25, h: .3, d: .2, vow: 'u', vow2: 'a', br: .3, ro: 0, g: .22 }), Ns(0, { t: 'bp', f: 2600, f1: 5000, ft: .5, q: 1.4, a: .3, d: .25, g: .05 }), Md(.12, { f: f * 4, k: [1, 1.5, 2], d: .3, g: .12 }), Vb({ size: 2.2, t: 1.6, damp: .3, mix: .4 })); return L; });
S('shield', 1.4, 2, r => { const p = r.u(.94, 1.08); return [Tn(0, { f: 70 * p, f1: 150 * p, ft: .14, a: .04, h: .16, d: .24, g: .9, fm: 2, fi: 1.7, fd: .3 }), Tn(0, { f: 141 * p, f1: 302 * p, ft: .14, a: .06, h: .12, d: .22, g: .4, vr: 8, vd: .015 }), Ns(0, { t: 'bp', f: 420, f1: 1900, ft: .16, q: 2.4, a: .08, d: .2, g: .36 }), Md(.13, { f: 610 * p, k: GLASS, d: .28, g: .3, beat: 5 }), Ns(0, { f: 900, d: .03, g: .4 }), Sat(1.4), Vb({ size: 1.9, t: 1.2, mix: .3 })]; });
S('nova', 2.9, 1, r => { const p = r.u(.95, 1.06); return [Ns(0, { t: 'bp', f: 2600, f1: 300, fe: 1, q: 1.6, a: .5, d: .02, g: .4, up: 3 }), Tn(0, { f: 90, f1: 420, ft: .5, a: .5, d: .015, g: .3, up: 3, fm: 1.5, fi: 1.5, fd: 2 }), Ns(.51, { t: 'hp', f: 1500, d: .02, g: 1 }), Ns(.51, { f: 7000, f1: 260, ft: .16, d: .33, g: 1.1 }), Tn(.51, { f: 150, f1: 31, ft: .1, d: .48, g: 1.6 }), Md(.51, { f: 392 * p, k: GLASS, d: .6, g: .35, beat: 4 }), Md(.52, { f: 587 * p, k: GLASS, d: .5, g: .25, beat: 5 }), Ns(.6, { t: 'bp', f: 3600, f1: 800, ft: .7, q: .9, a: .05, d: .5, g: .2, fl: .6, fr: 30 }), Sat(2.5), Vb({ size: 3, t: 2.2, damp: .5, mix: .36 })]; });
S('cloak', 1.2, 1, r => { const p = r.u(.92, 1.1); return [Ns(0, { t: 'bp', f: 3400 * p, f1: 260, ft: .24, q: 5, a: .06, h: .1, d: .2, g: .45 }), Ns(0, { t: 'bp', f: 2100 * p, f1: 170, ft: .28, q: 6, a: .09, h: .1, d: .2, g: .4 }), Ns(.05, { t: 'bp', f: 5200 * p, f1: 420, ft: .22, q: 5, a: .1, h: .05, d: .16, g: .2 }), Tn(0, { f: 340 * p, f1: 74, ft: .24, a: .05, d: .22, g: .4, fm: 1.01, fi: 1.2, fd: .4 }), Vb({ size: 1.8, t: 1.2, mix: .34 })]; });
S('charge', 2.0, 2, r => { const L = [Ns(0, { t: 'bp', f: 1300, f1: 320, fe: 1, q: .9, a: .9, d: .16, g: .3, up: 2 }), Ns(0, { f: 170, a: .7, h: .2, d: .24, g: .6, fl: .5, fr: 14 }), Vc(.15, { n: 9, f: [115, 250], con: [.8, 1.25, .8], a: .35, h: .35, d: .16, sp: .2, vow: 'ha', vow2: 'aa', br: .3, ro: .45, fq: 4.5, g: .55 })]; let t = 0; while (t < 1.35) { const g = .35 + t * .55; L.push(Tn(t, { f: r.u(120, 150), f1: 58, ft: .02, d: .045, g }), Ns(t, { f: r.u(500, 900), d: .014, g: g * .6 })); t += r.u(.055, .1); } L.push(Tn(1.05, { f: 130, f1: 44, ft: .04, d: .2, g: 1.3 }), Ns(1.05, { f: 1500, f1: 200, ft: .05, d: .09, g: .7 }), Sat(1.9), Vb({ size: 1.9, t: 1, damp: .55, mix: .24 })); return L; });
S('summon', 2.7, 1, r => { const f = r.pick([98, 104]); return [Vc(0, { n: 8, f: [f, f * 1.5], con: [.94, 1, 1.02], a: .9, h: .35, d: .2, sp: .1, vow: 'ou', vow2: 'aa', br: .2, ro: .1, g: .8 }), En(0, { f: f / 2, n: 4, det: 14, a: 1, h: .4, d: .2, g: .7, c0: 120, c1: 900, up: 1.6 }), Ns(0, { t: 'bp', f: 2300, f1: 250, fe: 1, q: 1.4, a: 1.3, d: .04, g: .35, up: 2.6 }), Tn(1.35, { f: 140, f1: 34, ft: .07, d: .32, g: 1.5 }), Ns(1.35, { f: 2600, f1: 220, ft: .08, d: .17, g: .8 }), Md(1.35, { f: 196, k: BELL, d: .4, g: .4, beat: 2 }), Sat(1.9), Vb({ size: 2.8, t: 1.9, damp: .5, mix: .36 })]; });

// — interface —
const U = (id, len, make, opt) => S('ui_' + id, len, 1, make, { sr: len > .4 ? SR : HI, pk: .8, ...opt });
const mal = (t, f, g, d = .12) => [Tn(t, { f, a: .003, d, g, fm: 2, fi: .7, fd: .02 }), Tn(t, { f: f * 2.01, a: .002, d: d * .4, g: g * .18 })];
U('click', .16, () => [Md(0, { f: 640, k: WOOD, d: .014, g: .7, ex: .001 }), ...mal(0, 330, .35, .025), Ns(0, { f: 1800, d: .004, g: .3 })]);
U('hover', .1, () => [Md(0, { f: 900, k: WOOD, d: .008, g: .5, ex: .001 }), Ns(0, { t: 'bp', f: 1500, q: 1, a: .003, d: .008, g: .15 })], { pk: .5 });
U('tick', .09, () => [Md(0, { f: 1150, k: WOOD, d: .007, g: .7, ex: .0007 })], { pk: .6 });
U('select', .34, () => [...mal(0, 392, .5, .05), ...mal(.045, 587.3, .42, .07), Md(0, { f: 520, k: WOOD, d: .01, g: .3 }), Vb({ size: .8, t: .4, mix: .14 })]);
U('place', .55, () => [Ns(0, { f: 1300, f1: 260, ft: .02, d: .035, g: .7 }), Tn(0, { f: 200, f1: 92, ft: .025, d: .06, g: .8 }), Md(0, { f: 290, k: STONE, d: .04, g: .55, ex: .003 }), Gr(.04, { dur: .2, n: 12, f: [700, 2600], d: [.001, .005], g: .2 }), Vb({ size: 1, t: .5, mix: .16 })]);
U('remove', .45, () => [Ns(0, { t: 'bp', f: 1500, f1: 350, ft: .08, q: 1.4, a: .02, d: .07, g: .5 }), Tn(0, { f: 260, f1: 105, ft: .06, a: .005, d: .07, g: .6 }), Gr(.03, { dur: .22, n: 14, f: [600, 2200], d: [.001, .005], g: .25 }), Vb({ size: .9, t: .4, mix: .14 })]);
U('error', .5, () => [0, .13].flatMap((t, i) => [Tn(t, { f: i ? 139 : 165, a: .004, h: .02, d: .05, g: .7, fm: 1, fi: 1.1, fd: .05 }), Ns(t, { f: 700, d: .012, g: .35 })]).concat([Vb({ size: .8, t: .3, mix: .1 })]));
U('order', .5, () => [Tn(0, { f: 170, f1: 82, ft: .02, d: .07, g: .9 }), Ns(0, { t: 'bp', f: 900, q: .8, d: .014, g: .5 }), ...mal(.03, 293.7, .32, .08), Md(0, { f: 380, k: WOOD, d: .02, g: .3 }), Vb({ size: 1, t: .5, mix: .16 })]);
U('pause', .6, () => [...mal(0, 440, .45, .09), ...mal(.09, 293.7, .5, .13), Vb({ size: 1.2, t: .7, mix: .22 })]);
const stab = (t, f, g, h, d, c1 = 1900) => En(t, { f, n: 3, det: 8, vd: .003, a: .05, h, d, g, c0: 220, c1, over: .7, body: [[420, 1.5, .8], [1100, 2, .4]], dry: .6 });
U('start', 2.6, () => [Tn(0, { f: 115, f1: 44, ft: .05, d: .3, g: 1.4 }), Ns(0, { f: 1700, f1: 240, ft: .04, d: .07, g: .7 }), Tn(.28, { f: 115, f1: 44, ft: .05, d: .3, g: 1.5 }), Ns(.28, { f: 1700, f1: 240, ft: .04, d: .07, g: .7 }), stab(.28, 73.4, .8, .7, .22), stab(.29, 146.8, .7, .7, .22), stab(.3, 220, .55, .65, .2), stab(.31, 293.7, .4, .6, .2), Sat(1.7), Vb({ size: 2.4, t: 1.8, mix: .3 })], { sr: SR });
U('win', 3.3, () => [stab(0, 146.8, .8, .16, .06), stab(.24, 146.8, .8, .16, .06), stab(.48, 196, .8, 1.3, .28), stab(.48, 246.9, .7, 1.3, .28), stab(.49, 293.7, .6, 1.3, .28), stab(.5, 392, .4, 1.25, .26, 2600), stab(.48, 98, .8, 1.3, .3), Ns(.48, { t: 'hp', f: 3000, a: .01, d: .55, g: .14 }), Tn(.48, { f: 120, f1: 45, ft: .05, d: .32, g: 1.4 }), Ns(.48, { f: 1600, f1: 220, ft: .04, d: .08, g: .7 }), Sat(1.6), Vb({ size: 2.8, t: 2.1, mix: .32 })], { sr: SR });
U('lose', 3.4, () => [stab(0, 146.8, .7, .55, .2, 1000), stab(0, 174.6, .55, .55, .2, 1000), stab(.75, 138.6, .7, 1.2, .35, 850), stab(.75, 110, .7, 1.2, .35, 850), stab(.76, 164.8, .5, 1.2, .35, 850), stab(.75, 55, .9, 1.3, .35, 600), Tn(.75, { f: 90, f1: 38, ft: .06, d: .4, g: 1.3 }), Ns(.75, { f: 700, f1: 150, ft: .06, d: .12, g: .5 }), Md(.75, { f: 110, k: BELL, d: .7, g: .35, beat: 1 }), Sat(1.5), Vb({ size: 3, t: 2.3, damp: .55, mix: .34 })], { sr: SR });

// — far battle loops (stereo, both channels from one seed so events keep their place) —
const pan2 = (r, c) => { const p = r.u(.12, .88); return sqrt(c ? p : 1 - p); };
S('bedGuns', 7.1, 1, (r, v, c) => { const L = []; for (let i = 0; i < 26; i++) { const g = pan2(r, c) * r.u(.15, .6), n = r.pick([1, 3, 5, 8, 11]), dt = r.u(.07, .13), f = r.u(420, 1900); let t = r.u(0, 8.8); for (let k = 0; k < n; k++) { L.push(Ns(t, { f: f * r.u(.8, 1.2), f1: 180, ft: .03, d: .035, g: g * r.u(.6, 1) })); t += dt * r.u(.92, 1.08); } }
  for (let i = 0; i < 13; i++) { const g = pan2(r, c) * r.u(.4, 1), t = r.u(0, 8.8), p = r.u(.75, 1.3); L.push(Tn(t, { f: 92 * p, f1: 38, ft: .07, a: .01, d: .22, g }), Ns(t, { f: 620 * p, f1: 110, ft: .1, a: .008, d: .24, g: g * .75 })); } L.push(Ns(0, { f: 150, a: .001, h: 20, d: 1, g: .09, fl: .6, fr: 3 }), Sat(1.5), Vb({ size: 3.4 + c * .23, t: 2.2, damp: .66, mix: .55, pre: .03 })); return L; }, { ch: 2, loop: 'x', same: 1 });
S('bedRoar', 6, 1, (r, v, c) => { const L = [Vc(0, { n: 18, f: [95, 300], con: [.95, 1.12, .92], a: .5, h: 1.4, d: .6, sp: 6.6, vow: 'aoh', vow2: 'oaa', br: .4, ro: .35, vd: .03, fq: 4, g: .9 }), Ns(0, { t: 'bp', f: 620, q: .7, a: .001, h: 20, d: 1, g: .08, fl: .5, fr: 4 }), Ns(0, { t: 'bp', f: 240, q: .9, a: .001, h: 20, d: 1, g: .08, fl: .5, fr: 3 })];
  for (let i = 0; i < 46; i++) { const g = pan2(r, c) * r.u(.05, .22); L.push(Md(r.u(0, 7.6), { f: r.u(520, 1500), k: [1, 1.48, 2.08, 2.74], d: r.u(.03, .09), g, ex: .0015 })); } L.push(Fl('lp', 3600), Vb({ size: 2.6 + c * .2, t: 1.5, damp: .5, mix: .5 })); return L; }, { ch: 2, loop: 'x', same: 1 });

// — ambience loops and grains —
S('a_wind', 5.1, 1, () => [Ns(0, { f: 9000, a: .001, h: 30, d: 1, g: .3, pink: 1, fl: .25, fr: 1.5 })], { ch: 2, loop: 'x' });
S('a_rain', 3.7, 1, () => [Ns(0, { t: 'bp', f: 3000, q: .45, a: .001, h: 30, d: 1, g: .12 }), Ns(0, { f: 500, a: .001, h: 30, d: 1, g: .05 }), Gr(0, { dur: 5.1, n: 620, f: [900, 5200], d: [.0008, .004], g: .55, pw: 3, fade: 0 })], { ch: 2, loop: 'x' });
S('a_insect', 4.3, 1, (r, v, c) => { const L = []; for (let i = 0; i < 4; i++) { const f = r.u(2700, 4700), am = r.u(13, 34); L.push(Ns(0, { t: 'bp', f, q: 26, a: .001, h: 30, d: 1, g: .1, fl: .9, fr: am, x2: 1 })); } for (let i = 0; i < 9; i++) { let t = r.u(0, 5); const f = r.u(3100, 4300), g = r.u(.03, .1); for (let k = 0; k < 5; k++) L.push(Tn(t + k * .045, { f, a: .008, d: .007, g })); } return L; }, { ch: 2, loop: 'x', sr: SR });
S('a_cicada', 3.7, 1, r => [Ns(0, { t: 'bp', f: 4300, q: 9, a: .001, h: 30, d: 1, g: .2, fl: .7, fr: 120 }), Ns(0, { t: 'bp', f: 5600, q: 12, a: .001, h: 30, d: 1, g: .12, fl: .8, fr: 90 }), Ns(0, { t: 'bp', f: 3300, q: 14, a: .001, h: 30, d: 1, g: .08, fl: 1, fr: 9 })], { ch: 2, loop: 'x' });
S('a_lava', 5.3, 1, r => [Ns(0, { f: 95, a: .001, h: 30, d: 1, g: .3, fl: .6, fr: 3, x2: 1 }), Ns(0, { f: 380, a: .001, h: 30, d: 1, g: .07, fl: .8, fr: 5 }), Gr(0, { dur: 6.3, n: 46, f: [70, 260], d: [.03, .09], g: .55, bend: .5, fade: 0, pw: 1.6 }), Gr(0, { dur: 6.3, n: 90, f: [500, 2600], d: [.001, .005], g: .16, fade: 0 })], { ch: 2, loop: 'x' });
S('a_drone', 4.9, 1, r => [En(0, { f: 55, n: 4, det: 10, vr: .4, vd: .003, a: .001, hold: 1, g: .5, c0: 200, c1: 340 }), Tn(0, { f: 82.4, a: .001, h: 30, d: 1, g: .16, vr: .23, vd: .004 }), Tn(0, { f: 110.3, a: .001, h: 30, d: 1, g: .14, am: .31, ad: .7 }), Tn(0, { f: 164.6, a: .001, h: 30, d: 1, g: .06, am: .19, ad: .9 }), Ns(0, { t: 'bp', f: 330, q: 7, a: .001, h: 30, d: 1, g: .04, fl: .6, fr: 1 })], { ch: 2, loop: 'x' });
S('g_bird', .75, 6, (r, v) => { const L = [], b = r.u(2100, 3300), n = 2 + v % 4; let t = .01; for (let i = 0; i < n; i++) { const f = b * r.u(.85, 1.25), l = r.u(.02, .05); L.push(Tn(t, { f: f * r.u(.8, 1.3), f1: f, ft: l * .6, a: .012, h: l, d: .012, g: r.u(.5, 1), vr: r.u(24, 40), vd: v % 2 ? .035 : .008 }), Ns(t, { t: 'bp', f, q: 8, a: .01, h: l, d: .01, g: .07 })); t += r.u(.075, .15); } L.push(Vb({ size: 2, t: .9, mix: .34 })); return L; });
S('g_gull', 1.1, 2, r => { const L = []; for (let i = 0; i < 2; i++) L.push(Vc(i * .4, { n: 1, f: [620, 760], con: [.85, 1.25, .75], a: .04, h: .1, d: .05, vow: 'e', vow2: 'a', br: .12, ro: .25, size: [1.25, 1.4], fq: 5, g: .7 })); L.push(Fl('lp', 4200), Vb({ size: 2.4, t: 1.2, mix: .4 })); return L; });
S('g_frog', .5, 3, r => { const f = r.u(180, 330), L = []; for (let i = 0; i < 7; i++) L.push(Md(i * r.j(.026, .1), { f, k: [1, 2.1, 3.7], d: .012, g: .3 + sin(i / 6 * PI) * .5, ex: .002 })); L.push(Vb({ size: 1.4, t: .5, mix: .2 })); return L; });
S('g_drip', .45, 4, r => { const f = r.u(620, 1250); return [Tn(0, { f, f1: f * 1.7, ft: .06, a: .001, d: .02, g: .7 }), Tn(.055, { f: f * 1.3, f1: f * 2, ft: .05, a: .001, d: .012, g: .25 }), Vb({ size: 1.8, t: .9, mix: .45 })]; });
S('g_creak', 1.3, 3, r => { const L = [], f = r.u(210, 340); let t = 0; while (t < .9) { L.push(Md(t, { f: f * (1 + t * .2), k: [1, 2.3, 3.6, 5.1], d: .014, g: .3 + .5 * sin(t / .9 * PI), ex: .002 })); t += r.u(.018, .04) * (1.6 - sin(t * 3)); } L.push(Vb({ size: 1.8, t: .9, damp: .5, mix: .3 })); return L; });
S('g_chime', 2.4, 2, (r, v) => { const f = [523, 659, 784, 880][v % 4] * r.u(.99, 1.01); return [Md(0, { f, k: [1, 2.01, 2.76, 5.2], d: .5, g: .6, ex: .003, beat: 1.4 }), Tn(0, { f: f / 2, a: .05, d: .4, g: .16 }), Vb({ size: 3, t: 2.2, damp: .3, mix: .5 })]; });
S('g_hiss', 1.4, 2, () => [Ns(0, { t: 'bp', f: 3200, f1: 1800, ft: .4, q: .8, a: .15, h: .15, d: .2, g: .4, fl: .4, fr: 30 }), Vb({ size: 1.8, t: .8, mix: .2 })]);
S('g_ice', 1.4, 3, r => [Md(0, { f: r.u(300, 480), k: GLASS, d: .05, g: .7, ex: .002 }), Tn(0, { f: r.u(1300, 1900), f1: 190, ft: .035, d: .07, g: .4 }), Ns(0, { t: 'hp', f: 2000, d: .006, g: .3 }), Gr(.02, { dur: .4, n: 14, f: [900, 3800], d: [.001, .006], g: .3 }), Vb({ size: 3.4, t: 1.6, damp: .4, mix: .5 })]);

// — orchestra: sustained notes loop from lp seconds to the end —
const I = (id, notes, len, make, opt = {}) => S('i_' + id, len, notes.length, (r, v) => make(r, 440 * pow(2, (notes[v] - 69) / 12), v), { notes, loop: 1.4, ...opt });
const STR = [[290, 1.4, .8], [560, 2, .55], [1150, 2, .45], [2600, 1.5, .3]];
I('low', [36, 43, 50], 3.1, (r, f) => [En(0, { f, n: 6, det: 9, vr: 4.6, vd: .0025, a: .16, hold: 1, g: 1, c0: 180, c1: min(1500, 500 + f * 7), br: .05, brf: 1500, body: STR, dry: .7 })]);
I('str', [55, 64, 73], 3, (r, f) => [En(0, { f, n: 7, det: 11, vr: 5.4, vd: .0045, a: .22, hold: 1, g: 1, c0: 400, c1: 2600 + f * 4, br: .05, brf: 3000, body: [[480, 1.4, .7], [1050, 2, .5], [2400, 1.6, .4]], dry: .6 })]);
I('spc', [40, 48, 56, 64], .45, (r, f) => [En(0, { f, n: 5, det: 10, vd: 0, a: .008, h: .035, d: .055, g: 1, c0: 250, c1: 1500 + f * 4, body: STR, dry: .5 }), Ns(0, { t: 'bp', f: 2300, q: .8, a: .002, d: .012, g: .05 }), Vb({ size: 1.2, t: .5, mix: .16 })], { loop: 0 });
I('brs', [43, 52, 61], 2.5, (r, f) => [En(0, { f, n: 3, det: 6, vr: 4.8, vd: .0025, a: .09, hold: 1, g: 1, c0: 240, c1: 1700 + f * 6, over: .45, br: .025, brf: 1200, body: [[380, 1.3, .7], [750, 1.8, .6], [1500, 2, .35]], dry: .7 })]);
I('hrn', [50, 60], 2.6, (r, f) => [En(0, { f, n: 2, det: 5, vr: 4.6, vd: .003, a: .11, hold: 1, g: 1, c0: 250, c1: 620 + f * 3, over: .25, br: .02, brf: 900, body: [[340, 1.5, .8], [640, 2, .4]], dry: .8 })]);
I('chr', [50, 58, 66], 3.4, (r, f, v) => [Vc(0, { n: 9, f: [f * .994, f * 1.006], con: [1, 1, 1], a: .35, hold: 1, h: 9, d: 1, sp: .08, vow: 'aoa', vow2: 'aoa', br: .14, ro: 0, vd: .007, fq: 6, g: 1, size: v > 1 ? [1.08, 1.2] : [.95, 1.04] }), Fl('lp', 4800)]);
I('tkl', [36, 36, 36], 1.5, r => [Tn(0, { f: 132, f1: 63, ft: .035, d: .22, g: 1 }), Tn(0, { f: 220, f1: 112, ft: .03, d: .14, g: .6 }), Tn(0, { f: 330, f1: 178, ft: .03, d: .07, g: .35 }), Ns(0, { f: 1800, f1: 380, ft: .03, d: .06, g: .95 }), Ns(0, { t: 'bp', f: 2200, q: .8, d: .01, g: .6 }), Sat(1.6), Vb({ size: 2.4, t: 1.4, damp: .6, mix: .3 })], { loop: 0 });
I('tkh', [50, 50, 50], .8, r => [Tn(0, { f: 235, f1: 142, ft: .02, d: .085, g: 1 }), Tn(0, { f: 390, f1: 262, ft: .02, d: .04, g: .4 }), Ns(0, { t: 'bp', f: 1700, q: .7, d: .014, g: .6 }), Sat(1.4), Vb({ size: 1.7, t: .8, damp: .5, mix: .24 })], { loop: 0 });
I('rim', [60, 60], .35, r => [Md(0, { f: 760, k: WOOD, d: .016, g: .9, ex: .0008 }), Ns(0, { t: 'bp', f: 3000, q: .8, d: .006, g: .4 }), Vb({ size: 1.4, t: .4, mix: .2 })], { loop: 0 });
I('cym', [60], 3, r => [Ns(0, { t: 'bp', f: 5200, q: .5, a: 2.1, d: .13, g: .5, up: 2.6 }), Ns(0, { t: 'bp', f: 1900, q: .7, a: 2.1, d: .14, g: .3, up: 2.2 }), Vb({ size: 2, t: 1, damp: .2, mix: .2 })], { loop: 0 });
I('crs', [60], 2.8, r => [Ns(0, { t: 'hp', f: 3600, a: .003, d: .5, g: .5 }), Ns(0, { t: 'bp', f: 1700, q: .6, a: .003, d: .35, g: .35 }), Md(0, { f: 610, k: [1, 1.34, 1.71, 2.23, 2.9, 3.7, 4.6], d: .5, g: .3, beat: 7 }), Vb({ size: 2, t: 1.4, damp: .25, mix: .2 })], { loop: 0 });
I('anv', [72], 1.3, r => [Md(0, { f: 905, k: METAL, d: .22, dk: .5, g: .8, ex: .0008, beat: 5 }), Ns(0, { t: 'hp', f: 3000, d: .004, g: .4 }), Fl('lp', 7500), Vb({ size: 2, t: 1.2, mix: .26 })], { loop: 0 });
I('bel', [66], 2.8, (r, f) => [Md(0, { f, k: BELL, d: .75, dk: .8, g: .8, ex: .003, beat: .9 }), Vb({ size: 2.6, t: 1.8, damp: .4, mix: .26 })], { loop: 0 });
I('plk', [50, 62], 1.6, (r, f) => [Pk(0, { f, d: .5, g: .7, br: .42 }), Pk(.004, { f: f * 1.003, d: .42, g: .4, br: .3 }), Md(0, { f: 260, k: WOOD, d: .02, g: .12 }), Vb({ size: 2, t: 1, damp: .4, mix: .2 })], { loop: 0 });

// Finishing, kept as plain functions so the engine compiles them once.
const peakOf = o => { let m = 0; for (let i = 0; i < o.length; i++) { const a = o[i] < 0 ? -o[i] : o[i]; if (a > m) m = a; } return m; };
const wrapLoop = (o, N, X) => { for (let i = 0; i < X; i++) { const a = i / X * PI / 2; o[i] = o[i] * sin(a) + o[N + i] * cos(a); } return o.slice(0, N); };   // tail melts into the head
const holdLoop = (o, s, x) => { const N = o.length; for (let i = 0; i < x; i++) { const a = i / x * PI / 2; o[N - x + i] = o[N - x + i] * cos(a) + o[s - x + i] * sin(a); } };   // end melts into what precedes the loop point
const trimEnd = o => { const m = peakOf(o) * .003; let e = o.length - 1; while (e > 2000 && abs(o[e]) < m) e--; if (e < o.length - 400) o = o.slice(0, e + 1); const N = o.length, F = floor(N * .14); for (let i = 0; i < F; i++) { const a = i / F; o[N - 1 - i] *= a * a * (3 - 2 * a); } return o; };
// loudest 60 ms after a gentle high-pass: roughly what the ear reports, so one number balances every sound
const levelOf = (o, sr, k) => { const W = floor(.06 * sr), hp = 1 - exp(-TAU * 160 / sr); let L = 0, z = 0, e = 0, w = 0; for (let i = 0; i < o.length; i++) { const x = o[i] *= k; z += (x - z) * hp; const y = x - z * .8; e += y * y; if (++w === W) { if (e > L) L = e; e = 0; w = 0; } } return sqrt(max(L, e) / W); };

function* makeGen(id, v = 0) {
  const R = RECIPES[id], sr = R.sr, N = floor(R.len * sr), X = R.loop === 'x' ? floor(.45 * sr) : 0, ch = []; let pk = 1e-9, loud = 0;
  for (let c = 0; c < R.ch; c++) {
    let o = new Float32Array(N + X); const seed = hash(id + ':' + v + (R.same ? '' : ':' + c)), r = new Rng(seed);
    for (const op of R.make(r, v, c)) { yield* op(o, sr, r); yield; }
    yield* pFilt(o, sr, 'hp', 20);
    if (R.loop === 'x') o = wrapLoop(o, N, X); else { for (let i = 0; i < 24; i++) o[i] *= i / 24; if (R.loop) holdLoop(o, floor(R.loop * sr), floor(.8 * sr)); else o = trimEnd(o); }
    yield; pk = max(pk, peakOf(o)); yield; ch.push(o); yield;
  }
  for (const o of ch) { loud = max(loud, levelOf(o, sr, R.pk / pk)); yield; }
  const len = ch[0].length / sr; return { id, v, sr, ch, loud, loop: R.loop === 'x' ? [0, len] : R.loop ? [R.loop, len] : null, note: R.notes ? R.notes[v] : 0 };
}
/** Synthesise one sound in one go. Returns { sr, ch: [Float32Array], loud, loop, note }. */
export function synth(id, v = 0) { const g = makeGen(id, v); let s; do s = g.next(); while (!s.done); return s.value; }

/** Hall-and-open-field impulse response: a few early slaps, then dense decorrelated noise that darkens as it fades. */
export function* impulseGen(sr) {
  const n = floor(2.6 * sr), out = [];
  for (let c = 0; c < 2; c++) {
    const o = new Float32Array(n), r = new Rng(91 + c * 7); let l = 0, l2 = 0, seed = r.int();
    for (let s = 0; s < n; s += CHUNK) { const e = min(n, s + CHUNK), t = s / sr, k = 1 - exp(-TAU * (6500 * exp(-t * 1.7) + 500) / sr), a0 = exp(-t * 3.1) * smooth(0, .05, t + .012), a1 = exp(-(t + CHUNK / sr) * 3.1) * smooth(0, .05, t + CHUNK / sr + .012); for (let i = s; i < e; i++) { seed = Math.imul(seed, 1664525) + 1013904223 | 0; l += (seed * N32 - l) * k; l2 += (l - l2) * k; o[i] = l2 * (a0 + (a1 - a0) * (i - s) / CHUNK); } yield; }
    for (let i = 0; i < 9; i++) { const p = floor((.011 + i * .013 + r.u(0, .011)) * sr), g = .5 * exp(-i * .28) * (r.next() < .5 ? -1 : 1); for (let q = 0; q < 24; q++) o[p + q] += g * exp(-q / 6); }
    const F = floor(n * .2); for (let i = 0; i < F; i++) o[n - 1 - i] *= i / F; yield; out.push(o);
  }
  return out;
}

// ───────────────────────────── 3. composer ─────────────────────────────
const SCALES = { aeolian: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11], mixo: [0, 2, 4, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11] };
const GROUPS = [[3, 3, 2, 3, 3, 2], [3, 3, 3, 3, 4], [4, 4, 4, 4], [3, 3, 4, 3, 3], [4, 3, 3, 4, 2], [6, 6, 4]];
/** Endless music for one mode. bar() returns { dur, ev } with ev = { t, i: instrument, n: midi, d: seconds, v: 0..1, lo, hi: tension window, a, r }. */
export class Score {
  constructor(mode, seedText) {
    const h = hash(seedText || 'last banner'), k = new Rng(h), r = this.r = new Rng(h ^ hash(mode)); this.mode = mode; this.b = 0;
    this.root = 36 + floor(k.next() * 12); if (this.root > 43) this.root -= 12;                // key belongs to the host, not the mode
    const minor = k.pick(['aeolian', 'dorian', 'phrygian', 'harmonic', 'aeolian']); this.scale = SCALES[mode === 'win' ? k.pick(['major', 'mixo']) : mode === 'lose' ? 'aeolian' : mode === 'build' && minor === 'phrygian' ? 'dorian' : minor];
    this.bpm = mode === 'battle' ? k.u(98, 132) : mode === 'build' ? k.u(80, 94) : mode === 'win' ? k.u(92, 104) : mode === 'lose' ? k.u(52, 60) : k.u(60, 72);
    this.group = mode === 'battle' ? k.pick(GROUPS) : [4, 4, 4, 4]; this.swing = r.u(0, .012);
    const ok = [0, 1, 2, 3, 4, 5, 6].filter(d => (this.semi(d + 4) - this.semi(d)) === 7), near = d => ok.filter(e => e !== d);
    const walk = end => { const p = [0]; while (p.length < 3) { const c = near(p[p.length - 1]).filter(e => p.length > 1 || e !== 0), w = c.map(e => ({ 3: 3, 5: 3, 4: 2, 6: 2, 2: 2, 1: 1.2 }[(e - p[p.length - 1] + 7) % 7] || 1)); let u = r.next() * w.reduce((a, b) => a + b, 0), i = 0; while ((u -= w[i]) > 0 && i < c.length - 1) i++; p.push(c[i]); } const e = end.filter(x => ok.includes(x) && x !== p[2]); p.push(e.length ? r.pick(e) : ok.find(x => x !== p[2])); return p; };
    this.progs = mode === 'lose' ? [[0, 6, 5, 4].map(d => ok.includes(d) ? d : 3), walk([4, 3])] : [walk([4, 6, 5]), walk([4, 6, 3]), walk([5, 3, 6])];
    this.motif = this.makeMotif(k); this.answer = this.motif.map((m, i, a) => ({ ...m, o: i >= a.length - 2 ? (i === a.length - 1 ? 0 : 1) : m.o + (i % 3 === 1 ? 1 : 0) }));
    this.ost = Array.from({ length: 16 }, () => r.pick([0, 0, 0, 2, 4])); this.arp = Array.from({ length: 8 }, (_, i) => [0, 2, 4, 7, 9, 7, 4, 2][(i + floor(this.group.length)) % 8] + (r.next() < .25 ? 2 : 0)); this.tk = Array.from({ length: 16 }, () => r.next());
  }
  semi(d) { return 12 * floor(d / 7) + this.scale[((d % 7) + 7) % 7]; }
  note(d, c) { const n = this.root + this.semi(d); return n + 12 * Math.round((c - n) / 12); }      // that degree in the octave nearest to c
  makeMotif(k) {  // two bars: chord tones on the strong beats, one leap that is answered by step
    const R = k.pick([[4, 2, 2, 8, 4, 2, 2, 8], [6, 2, 4, 4, 6, 2, 8], [8, 4, 4, 12, 4], [3, 3, 2, 8, 3, 3, 2, 8], [6, 6, 4, 4, 4, 8], [2, 2, 4, 8, 2, 2, 4, 8], [12, 2, 2, 8, 8]]), out = []; let s = 0, o = k.pick([0, 2, 4]), dir = k.next() < .6 ? 1 : -1, leap = 1 + floor(k.next() * 3);
    R.forEach((d, i) => { if (i) { o += i === leap ? dir * k.pick([3, 4]) : -dir * k.pick([1, 1, 1, 2, 0]); if (i === leap) dir = -dir * -1; if (o > 7 || o < -3) o = clamp(o, -2, 5); } if (s % 8 === 0) { const c = [-3, 0, 2, 4, 7]; o = c.reduce((a, b) => abs(b - o) < abs(a - o) ? b : a); } out.push({ s, d, o }); s += d; }); return out;
  }
  chord(d, c) { return [0, 2, 4].map(k => this.note(d + k, c)).sort((a, b) => a - b); }
  bar() {
    const { r, mode } = this, b = this.b++, st = 60 / this.bpm / 4, dur = st * 16, ev = [], ph = b >> 3, inP = b & 7, first = ph === 0;
    const hz = mode === 'menu' || mode === 'lose' || mode === 'win' && b >= 8 ? 2 : 1, prog = this.progs[[0, 0, 1, 0, 2, 1][ph % 6] % this.progs.length], deg = prog[floor(b / hz) % 4], fresh = b % hz === 0, last = inP === 7;
    const E = (s, i, n, d, v, lo = 0, o = {}) => ev.push({ t: max(0, s * st + (i[0] === 't' || i === 'spc' ? r.u(-.004, .006) : r.u(0, .014)) + (s & 1 ? this.swing : 0)), i, n, d: d * st, v: clamp(v * r.u(.92, 1.06), 0, 1.2), lo, hi: 2, ...o });
    const theme = (i, c, v, lo, o, src = b >> 1 & 1 ? this.answer : this.motif) => { const h = b & 1; for (const m of src) if ((m.s >= 16) === !!h) { const nx = this.note(deg, c); let n = this.root + this.semi(deg + m.o); n += nx - (this.root + this.semi(deg)); const top = i === 'str' ? 84 : i === 'brs' ? 72 : 70; while (n > top) n -= 12; E(m.s % 16, i, n, m.d * .96, v * (m.s % 8 ? .86 : 1), lo, o); } };
    const pad = (i, c, v, lo, o) => this.chord(deg, c).forEach((n, q) => E(0, i, n, 16 * hz * .99, v * (q ? .85 : 1), lo, o));
    const lowN = this.note(deg, 38);
    if (mode === 'battle') {
      const plan = first ? 0 : 1 + ph % 4, acc = new Set(); let q = 0; for (const g of this.group) { acc.add(q); q += g; }
      E(0, 'low', lowN, 15.6, .75, 0, { a: .08, r: .25 }); E(0, 'low', this.note(deg + 4, 45), 15.6, .45, .3);
      pad('str', 58, .3, .08, { a: .3, r: .5, hi: .75 }); if (inP % 2 === 0) E(0, 'str', this.note(0, 76), 31, .16, 0, { a: 1.2, r: 1, hi: .4 });
      for (let s = 0; s < 16; s++) { const A = acc.has(s), odd = s & 1, o = A ? this.ost[s] : 0; E(s, 'spc', this.note(deg + o, A ? 52 : 45), 1.2, A ? .8 : odd ? .4 : .5, odd && !A ? .5 : .14); if (A || !(s & 3)) E(s, 'spc', this.note(deg + o, A ? 64 : 57), 1.2, .42, .62); }
      for (let s = 0; s < 16; s++) { const A = acc.has(s); if (A) E(s, 'tkl', 36 + (s ? 1.5 : 0), 8, s ? .7 : 1, s === 0 ? .18 : s < 8 ? .34 : .28); else if (this.tk[s] > .52) E(s, 'tkh', 50 + (s & 1) * 2, 4, .3 + this.tk[s] * .25, .5); if (!(s & 1)) E(s, 'rim', 60, 2, s & 2 ? .3 : .18, .66); }
      if (last || inP === 3) for (let s = last ? 8 : 12; s < 16; s++) E(s, s % 3 ? 'tkh' : 'tkl', s % 3 ? 52 - (s - 8) * .7 : 37, 4, .35 + (s - 8) * .07, .42);
      if (inP === 0 && b) E(0, 'crs', 60, 16, .5, .4); if (last) E(max(0, 16 - 2.1 / st), 'cym', 60, 16, .5, .36);
      pad('chr', 62, .5, .5, { a: .25, r: .5 }); if (plan === 3) E(0, 'chr', this.note(deg, 50), 15, .5, .62);
      if (inP % 2 === 0) this.chord(deg, 52).forEach(n => E(0, 'brs', n, 13, .55, .56, { a: .5, r: .35 })); else E(12, 'brs', this.note(deg, 43), 3.4, .6, .6);
      if (acc.has(3) || acc.has(6)) for (const s of acc) if (s && s < 15 && inP % 4 === 3) this.chord(deg, 55).forEach(n => E(s, 'brs', n, 1.5, .55, .78, { r: .1 }));
      if (plan === 0 || plan === 2) theme('hrn', 55, .62, .04, { r: .3 }); if (plan === 2 || plan === 4 || plan === 1) { theme('brs', 55, .62, .48, { r: .18 }); theme('str', 72, .5, .66, { r: .2 }); }
      if (plan === 4) theme('str', 60, .42, .3, { r: .2 }); if (inP % 4 === 0) E(0, 'anv', 72, 8, .3, .8); if (inP % 4 === 2) E(8, 'anv', 74, 8, .2, .86);
    } else if (mode === 'win' && b < 8) {
      const f = b < 4; E(0, 'low', lowN, 15.6, .8); E(0, 'tkl', 36, 8, 1); E(8, 'tkl', 36, 8, .7); if (b & 1) for (let s = 12; s < 16; s++) E(s, 'tkh', 50, 4, .4 + (s - 12) * .1); if (b % 4 === 0) E(0, 'crs', 60, 16, .6); if (b === 3) E(max(0, 16 - 2.1 / st), 'cym', 60, 16, .5);
      this.chord(deg, 55).forEach(n => { E(0, 'brs', n, f ? 5 : 15, .7, 0, { r: .2 }); if (f) { E(6, 'brs', n, 1.6, .6); E(8, 'brs', n, 7.4, .72); } }); pad('chr', 64, .5, 0); theme('str', 72, .55, 0); theme('brs', 62, .55, 0); for (let s = 0; s < 16; s += 2) E(s, 'spc', this.note(deg + (s % 6 ? 0 : 4), 52), 1.4, .5);
    } else if (mode === 'build') {
      if (fresh) E(0, 'low', lowN, 15.6, .5, 0, { a: .3, r: .5 }); pad('str', 58, .24, 0, { a: .6, r: .8 });
      for (let s = 0; s < 16; s += 2) { const o = this.arp[s >> 1]; E(s, 'plk', this.note(deg, 55) + this.semi(deg + o) - this.semi(deg), 6, s % 8 ? .42 : .6); } if (ph & 1) for (const s of [0, 6, 10]) E(s, 'spc', this.note(deg, 45), 1.4, .45);
      E(0, 'tkl', 36, 8, .32); if (inP & 1) { E(10, 'tkh', 50, 4, .2); E(12, 'tkh', 48, 4, .25); } if (ph % 3 === 1) theme('hrn', 57, .46, 0, { r: .4 }); if (ph % 3 === 2) theme('str', 69, .3, 0, { a: .12, r: .4 }); if (inP === 0) E(0, 'bel', this.note(deg, 74), 16, .16); if (ph % 4 === 3) pad('chr', 60, .3, 0, { a: .8, r: 1 });
      for (let s = 0; s < 16; s += 4) E(s, 'rim', 60, 2, .16, .35); 
    } else {  // menu, lose, and the calm that follows a win
      const sad = mode === 'lose', v = sad ? .8 : 1, slow = { a: sad ? .9 : .7, r: 1.4 };
      if (fresh) { E(0, 'low', lowN, 31.6, .62 * v, 0, slow); E(0, 'low', this.note(deg + 4, 45), 31.6, .3, 0, slow); pad('str', sad ? 56 : 60, .36 * v, 0, slow); if (ph & 1 || sad) pad('chr', sad ? 53 : 62, .42, 0, { a: 1, r: 1.6 }); }
            if (!sad) { for (let s = 0; s < 8; s++) if (ph % 3 !== 0 || s % 2 === 0) E(s * 2, 'plk', this.note(deg, 55) + this.semi(deg + this.arp[(s + b) % 8]) - this.semi(deg), 8, s ? .24 : .36); if (b % 4 === 0) { E(0, 'tkl', 36, 8, .34); E(14, 'tkl', 36, 8, .2); } }
      if (ph % 3 === 1 || (first && !sad && inP >= 4)) theme('hrn', 57, .55, 0, { r: .5 }); if (ph % 3 === 2 || sad && inP >= 2) theme('str', sad ? 64 : 72, .36, 0, { a: .15, r: .5 }); if (inP === 0 || sad && inP === 4) E(0, 'bel', this.note(deg, sad ? 58 : 74), 16, sad ? .3 : .22); if (last && !sad) E(max(0, 16 - 2.1 / st), 'cym', 60, 16, .16);
    }
    ev.sort((x, y) => x.t - y.t); return { dur, ev };
  }
}
/** Mix of each instrument: gain, stereo places, reverb send, lowpass at tension 0 and 1. */
export const INST = { low: [.62, [-.35, .35], .25, 900, 2600], str: [.46, [-.5, .5], .45, 2600, 7000], spc: [.62, [-.25], .22, 1700, 6500], brs: [.62, [.28], .4, 1500, 6000], hrn: [.6, [.18], .55, 2200, 4200], chr: [.5, [-.45, .45], .6, 3200, 6000], tkl: [.95, [0], .3, 1500, 9000], tkh: [.6, [.3], .3, 3000, 9000], rim: [.4, [-.35], .3, 5000, 9000], cym: [.42, [-.2], .3, 6000, 12000], crs: [.42, [.2], .35, 6000, 12000], anv: [.4, [.4], .5, 5000, 8000], bel: [.42, [.35], .6, 4000, 6000], plk: [.5, [-.2], .45, 3500, 6000] };

// ───────────────────────────── 4. playback ─────────────────────────────
// carry: metres at which it is still just heard; vol: loudness by ear; gap: shortest time between two; cap: voices at once; send: reverb; wob: pitch wobble
const K = (carry, vol, gap, cap, send, wob = .06) => ({ carry, vol, gap, cap, send, wob });
export const KINDS = {
  shot0: K(170, .5, .032, 9, .14), shot1: K(240, .7, .04, 7, .18), shot2: K(180, .5, .04, 7, .16), shot3: K(190, .6, .06, 5, .2), shot4: K(190, .6, .045, 6, .18), shot5: K(480, 1.05, .06, 5, .3), shot6: K(750, 1.15, .09, 4, .4), shot7: K(320, .8, .07, 5, .22), shot8: K(150, .6, .09, 5, .1), shot9: K(130, .4, .04, 6, .14), shot10: K(170, .55, .05, 5, .2), shot11: K(700, 1.15, .2, 3, .35, .03), shot12: K(75, .34, .05, 4, .08), shot13: K(160, .6, .06, 5, .16), shot14: K(560, 1, .07, 5, .3),
  boom1: K(320, .85, .045, 7, .25), boom2: K(500, 1.1, .055, 7, .3), boom3: K(850, 1.35, .08, 6, .4), boom4: K(1600, 1.7, .35, 3, .5, .04),
  clash: K(60, .42, .03, 8, .1, .09), clashBig: K(150, .75, .07, 5, .2), block: K(60, .42, .04, 6, .1, .08), flesh: K(42, .34, .04, 5, .05, .1), step: K(130, .55, .06, 6, .14), stepBig: K(400, 1.15, .12, 4, .3, .05), engine: K(120, .4, .35, 4, .1), wing: K(95, .4, .12, 4, .1),
  crumble: K(240, .7, .08, 5, .2), collapse: K(620, 1.2, .3, 3, .35), tree: K(210, .65, .14, 4, .2), horn: K(800, .95, .5, 3, .5, .008), cheer: K(420, .7, .8, 3, .35, .04), scream: K(85, .32, .09, 5, .18, .1),
  blink: K(180, .55, .08, 4, .3), heal: K(130, .4, .2, 3, .4, .02), shield: K(180, .55, .15, 4, .3, .03), quake: K(520, 1.2, .5, 2, .3), nova: K(620, 1.2, .3, 3, .45, .03), cloak: K(120, .4, .2, 3, .3), charge: K(280, .75, .4, 3, .25), summon: K(420, .9, .4, 3, .45, .02), thunder: K(4000, 1.3, .8, 3, .5), splash: K(130, .5, .07, 5, .14), whistle: K(340, .5, .16, 4, .2)
};
const UI_VOL = { click: .3, hover: .1, tick: .16, select: .24, place: .42, remove: .32, error: .36, order: .38, pause: .32, start: .7, win: .75, lose: .7 };
// ambience: loops = [buffer, volume, rate, filter, Hz, q, gust depth, gust speed, extra volume and extra Hz (x) at full storm]; ones = [grain, mean seconds, volume, rate from, to]
const WORLDS = {
  verdane: { l: [['a_wind', .16, 1, 'lowpass', 520, .5, .5, .13, 2, 1.2], ['a_wind', .035, 1.3, 'highpass', 2400, .5, .6, .17, 2.5, 0], ['a_rain', 0, 1, 'lowpass', 9000, .5, .1, .1, .3, 0]], o: [['g_bird', 2.6, .13, .8, 1.25], ['g_bird', 7, .05, .55, .75]], hush: 1 },
  kharsis: { l: [['a_wind', .2, .9, 'bandpass', 380, .8, .7, .1, 2.4, 1.4], ['a_wind', .045, 1.5, 'highpass', 3000, .5, .8, .19, 5, 0]], o: [] },
  hroth: { l: [['a_wind', .22, .85, 'bandpass', 460, 1.2, .7, .12, 2, 1], ['a_wind', .1, .8, 'bandpass', 760, 7, .8, .09, 2.4, .5], ['a_wind', .05, 1.4, 'highpass', 2600, .5, .7, .2, 4, 0]], o: [['g_ice', 14, .1, .6, 1.1]] },
  cindral: { l: [['a_lava', .17, 1, 'lowpass', 2600, .5, .2, .06, .4, 0], ['a_wind', .1, .7, 'lowpass', 300, .5, .5, .1, 3, 2.5]], o: [['g_hiss', 8, .07, .6, 1], ['g_creak', 19, .05, .3, .45]] },
  morrowfen: { l: [['a_insect', .11, 1, 'lowpass', 7000, .5, .3, .07, -.6, 0], ['a_wind', .08, .8, 'lowpass', 420, .5, .5, .1, 3, 1.5], ['a_rain', 0, 1, 'lowpass', 6500, .5, .1, .1, .34, 0]], o: [['g_drip', 1.8, .1, .7, 1.3], ['g_frog', 3.6, .11, .7, 1.2]], hush: 1 },
  saltmere: { l: [['a_wind', .17, .7, 'lowpass', 700, .5, .85, .085, 1, .6], ['a_wind', .09, 1.2, 'bandpass', 1300, .5, .8, .15, 2.5, .4], ['a_rain', 0, 1, 'lowpass', 9000, .5, .1, .1, .26, 0]], o: [['g_gull', 9, .08, .85, 1.15]], hush: 1 },
  graywake: { l: [['a_rain', .13, .95, 'lowpass', 6500, .5, .2, .08, 2.2, .3], ['a_wind', .13, .8, 'bandpass', 420, .9, .7, .11, 2.2, .8]], o: [['g_creak', 7, .09, .6, 1.1], ['g_drip', 3.5, .06, .6, 1]] },
  lumenfall: { l: [['a_drone', .13, 1.5, 'lowpass', 900, .7, .4, .05, .3, 0], ['a_drone', .07, 2.25, 'bandpass', 700, 1.5, .8, .08, .3, 0], ['a_wind', .04, 1, 'bandpass', 1700, 4, .8, .07, 2, 0], ['a_rain', 0, 1.15, 'lowpass', 7000, .5, .1, .1, .22, 0]], o: [['g_chime', 5, .085, .5, 1.5], ['g_drip', 6, .05, .5, .9]] },
  auric: { l: [['a_wind', .17, .9, 'lowpass', 600, .5, .6, .11, 2.2, 1.2], ['a_cicada', .05, 1, 'lowpass', 7500, .5, .6, .09, -.7, 0], ['a_wind', .03, 1.4, 'highpass', 2800, .5, .7, .16, 5, 0]], o: [['g_bird', 8, .06, .6, .9]], hush: 1 },
  nullreach: { l: [['a_drone', .085, .75, 'lowpass', 210, .7, .2, .06, .3, 0], ['a_wind', .045, .8, 'bandpass', 620, 1, .95, .21, .4, 0]], o: [['g_creak', 16, .04, .35, .5]] },
  underhallow: { l: [['a_drone', .11, .8, 'lowpass', 340, .7, .4, .05, .3, 0], ['a_wind', .07, .6, 'bandpass', 310, 3, .8, .06, 2, .6], ['a_rain', .02, .7, 'bandpass', 1500, .8, .5, .05, 6, .3]], o: [['g_drip', 1.5, .12, .5, 1.1], ['g_chime', 11, .06, .3, .7], ['g_creak', 23, .04, .3, .4]] },
  stillwrack: { l: [['a_wind', .13, 1, 'lowpass', 640, .5, .7, .09, 2.4, 1.2], ['a_rain', .035, .5, 'lowpass', 900, .6, .9, .16, 4, 4], ['a_wind', .03, 1.6, 'bandpass', 1900, 6, .9, .11, 3, .2]], o: [['g_gull', 7, .08, .7, 1], ['g_creak', 9, .08, .3, .6], ['g_drip', 5, .06, .8, 1.3]], hush: 1 },
  jadewend: { l: [['a_insect', .06, 1.15, 'lowpass', 7500, .5, .4, .07, -.7, 0], ['a_rain', .045, .8, 'lowpass', 2300, .5, .3, .06, 5, 1.8], ['a_wind', .07, 1.05, 'lowpass', 560, .5, .6, .12, 3, 1.4]], o: [['g_frog', 3, .09, .9, 1.5], ['g_bird', 5, .1, 1, 1.5], ['g_drip', 2.6, .07, .9, 1.5], ['g_chime', 17, .05, .8, 1.3]], hush: 1 },
  keraune: { l: [['a_drone', .07, 2.9, 'bandpass', 1250, 5, .7, .13, 2, .4], ['a_drone', .09, .7, 'lowpass', 260, .7, .3, .05, .6, 0], ['a_wind', .15, .75, 'bandpass', 540, 1.4, .8, .14, 1.8, .8], ['a_wind', .04, 1.7, 'highpass', 3600, .5, .9, .23, 3, 0]], o: [['g_hiss', 2.8, .08, 1.3, 2.2], ['g_ice', 9, .08, 1, 1.8], ['g_chime', 13, .05, 1.4, 2.1]] },
  aerholt: { l: [['a_wind', .2, 1.05, 'lowpass', 760, .5, .7, .12, 2, 1.2], ['a_wind', .06, 1.45, 'highpass', 2500, .5, .8, .17, 3.5, 0], ['a_rain', 0, 1, 'lowpass', 9000, .5, .1, .1, .26, 0]], o: [['g_bird', 4, .11, 1.1, 1.7], ['g_gull', 13, .06, 1.1, 1.4], ['g_chime', 15, .05, .6, 1]], hush: 1 }
};
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const DISTFADE = (d, c) => { const k = d / c; if (k >= 1.5) return 0; const w = 1 - k * k / 2.25; return w / (1 + pow(k * 8, 1.25)); };   // 1 near, about -28 dB at the carry distance, silent at 1.5x

export class Sound {
  constructor() {
    this.ctx = null; this.dead = false; this.started = false; this.vol = { master: .8, sfx: .9, music: .6, amb: .7 }; this.L = { x: 0, y: 0, z: 0, rx: 1, ry: 0, rz: 0 };
    this.bufs = {}; this.queue = []; this.voices = []; this.last = {}; this.done = 0; this.total = 1; this.bytes = 0; this.genMs = 0; this.maxSlice = 0;
    this.scale = 1; this.cents = 0; this.duck = 0; this.tens = 0; this.tensTo = 0; this.deck = null; this.want = null; this.b = { i: 0, d: 0 }; this.amb = null; this.st = 0; this.acc = 0; this.farT = 3; this.mvoices = 0; this.rng = new Rng(Date.now() & 0xffffff);
  }
  /** True once every positioned sound has at least one variant (or if this browser has no audio at all). */
  get ready() { return this.dead || (this.started && !this.need); }
  /** 0..1 share of all sounds generated. */
  get progress() { return this.dead ? 1 : this.done / this.total; }

  start() {
    if (this.dead) return; if (this.started) { this.resume(); return; }
    try {
      const g = globalThis, C = g.AudioContext || g.webkitAudioContext; if (!C) throw 0;
      let x; try { x = new C({ latencyHint: 'interactive' }); } catch { x = new C(); } this.ctx = x; this._graph(); this.started = true; this._plan(); this.resume(); this._pump();
    } catch { this.dead = true; this.ctx = null; }
  }
  _try(f) { if (!this.ctx || this.dead) return; try { return f(this.ctx); } catch { this.errs = (this.errs || 0) + 1; if (this.errs > 60) { this.dead = true; this.ctx = null; } } }
  suspend() { this._try(c => { const p = c.suspend(); p && p.catch && p.catch(() => {}); }); }
  resume() { this._try(c => { if (c.state !== 'running') { const p = c.resume(); p && p.catch && p.catch(() => {}); } }); }
  setVol(v = {}) { for (const k in this.vol) if (Number.isFinite(v[k])) this.vol[k] = sat01(v[k]); this._try(() => this._vols()); }
  _to(p, v, tc = .05) { p.setTargetAtTime(v, this.ctx.currentTime, tc); }
  _vols(tc = .05) {
    const v = this.vol, q = x => x * x, slow = this.scale < .02 ? 0 : 1; this._to(this.master.gain, q(v.master) * 1.25, tc); this._to(this.sfx.gain, q(v.sfx) * .62 * slow, tc); this._to(this.sfxSend.gain, q(v.sfx) * .62 * slow, tc); this._to(this.uiBus.gain, q(v.sfx), tc);
    this._to(this.mus.gain, q(v.music) * 1.6 * (1 - .45 * this.duck), .12); this._to(this.musSend.gain, q(v.music) * 1.6, tc); this._to(this.ambBus.gain, q(v.amb) * (1 - .3 * this.duck), .12); this._to(this.bedBus.gain, max(q(v.amb), q(v.sfx) * .8) * (v.sfx ? 1 : 0) * slow, tc);
  }
  _graph() {
    const c = this.ctx, G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, F = (f, to) => { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = .4; b.connect(to); return b; };
    // limiter: compressor catches the bulk, a soft curve makes clipping impossible
    const clip = c.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i <= 2048; i++) { const x = (i / 1024 - 1) * 4, a = abs(x); cv[i] = (a < .6 ? x : Math.sign(x) * (.6 + .37 * Math.tanh((a - .6) / .37))); } clip.curve = cv; clip.connect(c.destination);
    const pre = G(.25, clip); this.comp = c.createDynamicsCompressor(); const k = this.comp; k.threshold.value = -12; k.knee.value = 10; k.ratio.value = 8; k.attack.value = .004; k.release.value = .22; k.connect(pre);
    this.master = G(1, k); this.sfxLP = F(18000, this.master); this.sfx = G(1, this.sfxLP); this.musLP = F(18000, this.master); this.mus = G(1, this.musLP); this.ambBus = G(1, this.sfxLP); this.bedBus = G(1, this.sfxLP); this.uiBus = G(1, this.master);
    this.conv = c.createConvolver(); this.wet = G(.9, this.master); this.conv.connect(this.wet); this.sfxSend = G(1, this.conv); this.musSend = G(1, this.conv);
    this.bend = null; if (c.createConstantSource) { this.bend = c.createConstantSource(); this.bend.offset.value = 0; this.bend.start(); }
    this.inst = {}; this._vols(.001);
  }

  // — buffer factory: runs the generators for a few milliseconds at a time —
  _plan() {
    const T = (id, v, p) => this.queue.push({ id, v, p }), all = Object.keys(KINDS);
    for (const id of ['ui_click', 'ui_hover', 'ui_select', 'ui_start', 'ui_order', 'ui_place']) T(id, 0, 0);
    this.queue.push({ id: '_ir', v: 0, p: 1 });
    for (const [id, p] of [['i_low', 2], ['i_str', 2.1], ['i_hrn', 2.2], ['i_plk', 2.3], ['i_tkl', 2.4], ['i_chr', 2.5], ['i_bel', 2.6], ['i_spc', 4], ['i_tkh', 4.1], ['i_brs', 4.2], ['i_crs', 4.3], ['i_cym', 4.4], ['i_rim', 4.5], ['i_anv', 4.6]]) for (let v = 0; v < RECIPES[id].n; v++) T(id, v, p + v * .01);
    for (const id in RECIPES) if (id.startsWith('ui_') && !this.queue.some(q => q.id === id)) T(id, 0, 3.9);
    const top = ['shot0', 'clash', 'boom2', 'shot1', 'block', 'boom1', 'shot5', 'step', 'flesh', 'scream', 'boom3', 'stepBig', 'horn', 'cheer']; this.need = all.length;
    for (const id of all) for (let v = 0; v < RECIPES[id].n; v++) T(id, v, v ? 6 + v : top.includes(id) ? 3 : 3.5); T('bedGuns', 0, 5); T('bedRoar', 0, 5.1);
    this.total = this.queue.length; this.queue.sort((a, b) => a.p - b.p);
  }
  _want(id, p = .5) {  // pull something needed now to the front, adding it if it is only made on demand
    if (!RECIPES[id]) return; let hit = !!this.bufs[id] || !!this.job && this.job.q.id === id; for (const q of this.queue) if (q.id === id) { hit = true; if (q.v === 0 || id[1] === '_') q.p = min(q.p, p); }
    if (!hit) { for (let v = 0; v < RECIPES[id].n; v++) this.queue.push({ id, v, p }); this.total += RECIPES[id].n; this.bufs[id] = []; } this.dirty = true; if (!this.pumping) this._pump();
  }
  _pump() {
    if (this.dead || !this.ctx) return; this.pumping = true;
    const t0 = now(); let t = t0;
    try {
      do {
        if (!this.job) { if (this.dirty) { this.queue.sort((a, b) => a.p - b.p); this.dirty = false; } const q = this.queue.shift(); if (!q) { this.pumping = false; return; } this.job = { q, g: q.id === '_ir' ? impulseGen(this.ctx.sampleRate) : makeGen(q.id, q.v) }; }
        const s = this.job.g.next(); if (s.done) { this._store(this.job.q, s.value); this.job = null; if (now() - t0 > 2) break; }
        t = now();
      } while (t - t0 < 4);
    } catch { this.job = null; this.done++; }
    const dt = now() - t0; this.genMs += dt; if (dt > this.maxSlice) this.maxSlice = dt; setTimeout(() => this._pump(), 6);
  }
  _store(q, s) {
    const c = this.ctx; this.done++; if (/^[ag]_/.test(q.id) && !this.bufs[q.id]) return;   // the world changed while it was being made
    const put = (ch, sr) => { const b = c.createBuffer(ch.length, ch[0].length, sr); ch.forEach((d, i) => b.copyToChannel ? b.copyToChannel(d, i) : b.getChannelData(i).set(d)); this.bytes += ch.length * ch[0].length * 4; return b; };
    if (q.id === '_ir') { this.conv.buffer = put(s, c.sampleRate); return; }
    const e = { buf: put(s.ch, s.sr), g: clamp(.2 / max(.01, s.loud), .25, 4), loop: s.loop, note: s.note, dur: s.ch[0].length / s.sr }, a = this.bufs[q.id] || (this.bufs[q.id] = []); if (!a.length && KINDS[q.id]) this.need--; a.push(e);
  }
  _src(e, bend = true) { const s = this.ctx.createBufferSource(); s.buffer = e.buf; if (e.loop) { s.loop = true; s.loopStart = e.loop[0]; s.loopEnd = e.loop[1]; } if (bend && this.bend && s.detune) { this.bend.connect(s.detune); s._b = 1; } return s; }
  _bye(s, nodes, fn) { s.onended = () => { s.onended = null; try { if (s._b) this.bend.disconnect(s.detune); s.disconnect(); for (const n of nodes) n.disconnect(); } catch { } fn && fn(); }; }
  _pan(p) { const c = this.ctx; if (c.createStereoPanner) { const n = c.createStereoPanner(); n.pan.value = p; n.set = (v, tc) => this._to(n.pan, v, tc); return n; } const g = c.createGain(); g.set = () => {}; return g; }

  // — positioned sounds —
  listener(px, py, pz, rx, ry, rz) { if (!Number.isFinite(px + py + pz + rx + ry + rz)) return; const l = this.L; l.x = px; l.y = py; l.z = pz; const n = Math.hypot(rx, ry, rz) || 1; l.rx = rx / n; l.ry = ry / n; l.rz = rz / n; }
  _place(x, y, z, k) { const l = this.L, dx = x - l.x, dy = y - l.y, dz = z - l.z, d = Math.hypot(dx, dy, dz), near = k.carry * .08; return { d, g: DISTFADE(d, k.carry), p: clamp((dx * l.rx + dy * l.ry + dz * l.rz) / max(d, near, 1) * .85, -.85, .85), f: 17000 / (1 + pow(d / 110, 1.25)) + 160 }; }
  play(kind, x, y, z, opt = {}) { this._try(c => this._play(c, typeof kind === 'number' ? 'shot' + kind : kind, x, y, z, opt)); }
  _play(c, kind, x, y, z, { vol = 1, pitch = 1, delay = 0, flat = null } = {}) {
    const k = KINDS[kind], set = this.bufs[kind]; if (!k || !(vol > 0) || !Number.isFinite(x + y + z + vol + pitch + delay) || c.state === 'suspended' || this.scale < .02) return; if (!set || !set.length) { this._want(kind); return; }
    const P = flat || this._place(x, y, z, k), T = c.currentTime, lev = k.vol * vol * P.g; if (lev < .0035) return;
    const la = this.last[kind] || (this.last[kind] = { t: -9, l: 0, v: 0 }); if (T - la.t < k.gap && lev <= la.l * 1.5) return;   // too soon after an equal or louder one
    const V = this.voices; let same = 0, qs = null, qa = null, ls = 1e9, lla = 1e9, top = 0;
    for (const v of V) { const now = v.lev * pow(max(.02, 1 - (T - v.t0) / v.dur), 1.4); if (now > top) top = now; if (now < lla) { lla = now; qa = v; } if (v.kind === kind) { same++; if (now < ls) { ls = now; qs = v; } } }
    if (V.length > 22 && lev < top * .07) return;   // it would be masked anyway: keep the mix clear
    if (same >= k.cap) { if (ls >= lev) return; this._steal(qs); } else if (V.length >= 40) { if (lla >= lev) return; this._steal(qa); }
    la.t = T; la.l = lev; let i = floor(this.rng.next() * set.length); if (i === la.v && set.length > 1) i = (i + 1) % set.length; la.v = i;
    const e = set[i], rate = clamp(pitch, .25, 4) * pow(2, this.rng.u(-k.wob, k.wob) * 1.4), when = T + max(0, delay) + min(.8, P.d / 343) + this.rng.u(0, k.gap * .8), s = this._src(e), g = c.createGain(), p = this._pan(P.p), nodes = [g, p]; s.playbackRate.value = rate;
    let head = g, f = null; if (P.f < 13000 || e.dur > 1.2) { f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = P.f; f.Q.value = .3; s.connect(f); f.connect(g); nodes.push(f); } else s.connect(g);
    const m = k.vol * vol * e.g; g.gain.value = m * P.g; g.connect(p); p.connect(this.sfx);
    const w = c.createGain(); w.gain.value = k.send * (1 + min(1.6, P.d / 260)); g.connect(w); w.connect(this.sfxSend); nodes.push(w);
    const v = { kind, s, g, p, f, m, x, y, z, k, lev, t0: when, dur: e.dur / rate, flat: !!flat }; V.push(v); this._bye(s, nodes, () => { const q = V.indexOf(v); if (q >= 0) V.splice(q, 1); }); s.start(when);
    if (kind[0] === 'b' && kind[1] === 'o' || kind === 'nova' || kind === 'collapse') this.duck = min(1, this.duck + lev * .5);
  }
  _steal(v) { const q = this.voices.indexOf(v); if (q >= 0) this.voices.splice(q, 1); const T = this.ctx.currentTime; try { v.g.gain.setTargetAtTime(0, T, .012); v.s.stop(T + .07); } catch { } }

  ui(kind) { this._try(c => { const a = this.bufs['ui_' + kind]; if (!a || !a.length) { this._want('ui_' + kind); return; } const T = c.currentTime, l = this.last['ui' + kind] || -9; if (T - l < .035) return; this.last['ui' + kind] = T; const s = this._src(a[0], false), g = c.createGain(); s.playbackRate.value = this.rng.u(.985, 1.015); g.gain.value = (UI_VOL[kind] || .3) * a[0].g; s.connect(g); g.connect(this.uiBus); this._bye(s, [g]); s.start(); }); }

  // — far battle bed and ambience —
  bed(intensity, dist = 0) { this.b.i = sat01(+intensity || 0); this.b.d = max(0, +dist || 0); }
  _loop(id, vol, rate, type, hz, q, bus) {
    const e = this.bufs[id] && this.bufs[id][0]; if (!e) { this._want(id, .6); return null; } const c = this.ctx, s = this._src(e), f = c.createBiquadFilter(), g = c.createGain(); s.playbackRate.value = rate; f.type = type; f.frequency.value = clamp(hz, 30, 15000); f.Q.value = q; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(bus); s.start(c.currentTime + .01, this.rng.next() * e.dur * .9);
    const L = { s, f, g, e, stop: tc => { this._to(g.gain, 0, tc); try { s.stop(c.currentTime + tc * 6); } catch { } } }; this._bye(s, [f, g]); return L;
  }
  _bed() {
    const { i, d } = this.b, B = this.bl || (this.bl = {}); if (i > .01) { B.g = B.g || this._loop('bedGuns', 0, .97, 'lowpass', 900, .3, this.bedBus); B.r = B.r || this._loop('bedRoar', 0, 1, 'lowpass', 900, .3, this.bedBus); B.off = 0; }
    else if (B.g || B.r) { if (++B.off > 80) { B.g && B.g.stop(.5); B.r && B.r.stop(.5); this.bl = {}; return; } }
    const far = 1 / (1 + d / 420), fc = 350 + 5200 * pow(far, 1.6); if (B.g) { this._to(B.g.g.gain, pow(i, .8) * .5 * (.35 + .65 * far) * B.g.e.g, .7); this._to(B.g.f.frequency, fc, .5); } if (B.r) { this._to(B.r.g.gain, pow(i, 1.2) * .42 * far * B.r.e.g, .9); this._to(B.r.f.frequency, fc * .8, .5); }
  }
  ambience(worldId, storm = 0) { this.st = sat01(+storm || 0); const id = WORLDS[worldId] ? worldId : null; if (this.amb && this.amb.id === id) return; this._try(() => { if (this.amb) for (const l of this.amb.l) l && l.stop(.6); this.amb = id ? { id, w: WORLDS[id], l: WORLDS[id].l.map(() => null), n: WORLDS[id].o.map(o => o[1] * this.rng.next()) } : null; this._evict(); if (id) for (const o of WORLDS[id].o) this._want(o[0], 2.9); }); if (!this.ctx) this.ambLater = worldId; }
  _evict() {  // keep only this world's loops and grains in memory
    const keep = new Set(this.amb ? [...this.amb.w.l, ...this.amb.w.o].map(e => e[0]) : []); this.queue = this.queue.filter(q => !/^[ag]_/.test(q.id) || keep.has(q.id) || (this.total--, false));
    for (const id in this.bufs) if (/^[ag]_/.test(id) && !keep.has(id)) { for (const e of this.bufs[id]) this.bytes -= e.buf.length * e.buf.numberOfChannels * 4; delete this.bufs[id]; }
  }
  _amb(dt) {
    if (this.ambLater) { const w = this.ambLater; this.ambLater = null; this.ambience(w, this.st); } const A = this.amb; if (!A) return; const T = this.ctx.currentTime, st = this.st;
    A.w.l.forEach((l, i) => {
      const [id, vol, rate, type, hz, q, dep, spd, sv, sf] = l, target = id === 'a_rain' && !vol ? sv * st : vol * max(0, 1 + sv * st); if (!A.l[i]) { if (target > .002) A.l[i] = this._loop(id, 0, rate, type, hz, q, this.ambBus); if (!A.l[i]) return; }
      const a = T * TAU * spd * (1 + st * .8) + i * 2.1, gust = .5 + .5 * (sin(a) * .55 + sin(a * 2.37 + 1) * .28 + sin(a * .41 + 2) * .3), n = A.l[i], m = 1 - dep + dep * 1.5 * sat01(gust);
      this._to(n.g.gain, target * m * n.e.g * 2.2, .35); if (id === 'a_wind') this._to(n.f.frequency, clamp(hz * (1 + sf * st) * (.72 + .6 * dep * gust + .28 * (1 - dep)), 40, 12000), .4);
    });
    A.w.o.forEach((o, i) => { if ((A.n[i] -= dt) > 0) return; const [id, every, vol, a, b] = o; A.n[i] = every * -Math.log(1 - this.rng.next() * .95) + .15; const set = this.bufs[id], v = vol * (A.w.hush ? 1 - .9 * max(st, sat01(this.b.i * 1.4)) : 1); if (!set || !set.length || v < .006) return; this._one(this.rng.pick(set), v * this.rng.u(.4, 1), this.rng.u(a, b), this.rng.u(-.8, .8), this.ambBus, .35); });
  }
  _one(e, vol, rate, pan, bus, send, hz = 0) { const c = this.ctx, s = this._src(e), g = c.createGain(), p = this._pan(pan), w = c.createGain(), n = [g, p, w]; s.playbackRate.value = rate; g.gain.value = vol * e.g; w.gain.value = send; let h = g; if (hz) { h = c.createBiquadFilter(); h.type = 'lowpass'; h.frequency.value = hz; h.connect(g); n.push(h); } s.connect(h); g.connect(p); p.connect(bus); g.connect(w); w.connect(bus === this.ambBus || bus === this.bedBus ? this.sfxSend : this.musSend); this._bye(s, n); s.start(); }

  // — music —
  music(mode, tension = 0, seedText = '') { this.tensTo = sat01(+tension || 0); const key = mode ? mode + '|' + seedText : null; if (key === this.mkey) return; this.mkey = key; this.want = mode ? [String(mode), String(seedText)] : null; this.swap = true; if (mode === 'battle') this._try(() => { for (const i of ['spc', 'tkh', 'brs', 'rim']) this._want('i_' + i, 1.5); }); }
  _music(dt) {
    const c = this.ctx, T = c.currentTime; if (this.swap) { this.swap = false; const d = this.deck; if (d) { this._to(d.out.gain, 0, .35); setTimeout(() => { try { for (const s of d.live) s.stop(); d.out.disconnect(); d.snd.disconnect(); for (const i in d.ch) for (const n of d.ch[i].all) n.disconnect(); } catch { } }, 2600); this.deck = null; }
      if (this.want) { const out = c.createGain(), snd = c.createGain(); out.connect(this.mus); snd.connect(this.musSend); const D = this.deck = { out, snd, live: new Set(), ch: {}, score: new Score(this.want[0], this.want[1]), next: T + (d ? .7 : .15), bar: null, i: 0 }; this.tens = max(this.tens * .5, this.tensTo * .6); D.mode = this.want[0]; } }
    this.tens += (this.tensTo - this.tens) * (1 - exp(-dt / (this.tensTo > this.tens ? 1.2 : 3.5))); const D = this.deck; if (!D || !this.bufs.i_low || !this.bufs.i_str || c.state === 'suspended') return;
    const sp = pow(2, clamp(this.cents, -1200, 0) / 1200), t = this.tens; if (D.next < T - .05) { if (D.bar) { D.bar = null; } D.next = T + .1; }
    for (const i in D.ch) { const h = D.ch[i], q = INST[i]; this._to(h.f.frequency, q[3] + (q[4] - q[3]) * (D.mode === 'battle' ? t : .35 + .3 * t), .4); }
    for (let guard = 0; guard < 400; guard++) {
      if (!D.bar) { D.bar = D.score.bar(); D.i = 0; D.t0 = D.next; D.pos = 0; }
      const ev = D.bar.ev[D.i], at = ev ? ev.t : D.bar.dur, when = D.t0 + (at - D.pos) / sp; if (when > T + .55) break;
      D.t0 = when; D.pos = at; D.next = when; if (!ev) { D.bar = null; continue; } D.i++;
      const w = smooth(ev.lo - .07, ev.lo + .07, t + (ev.lo ? 0 : 1)) * (ev.hi > 1.5 ? 1 : 1 - smooth(ev.hi - .1, ev.hi + .1, t)); if (w > .04) this._note(D, ev, when, w, sp);
    }
  }
  _chan(D, i) { if (D.ch[i]) return D.ch[i]; const c = this.ctx, q = INST[i], f = c.createBiquadFilter(), g = c.createGain(), s = c.createGain(); f.type = 'lowpass'; f.Q.value = .3; f.frequency.value = q[3]; g.gain.value = q[0]; s.gain.value = q[2]; const ins = q[1].map(p => { const n = this._pan(p); n.connect(f); return n; }); f.connect(g); g.connect(D.out); g.connect(s); s.connect(D.snd); return D.ch[i] = { f, ins, all: [f, g, s, ...ins] }; }
  _note(D, ev, when, w, sp) {
    const set = this.bufs['i_' + ev.i]; if (!set || !set.length || D.live.size > 72) return; let e = set[0]; const drum = !e.loop && RECIPES['i_' + ev.i].notes.every(n => n === e.note); if (drum) e = this.rng.pick(set); else for (const x of set) if (abs(x.note - ev.n) < abs(e.note - ev.n)) e = x;
    const c = this.ctx, H = this._chan(D, ev.i), rate = pow(2, (ev.n - e.note) / 12), v = ev.v * w * e.g * .6, a = ev.a ?? .012, d = ev.d / sp, r = ev.r ?? (e.loop ? .22 : .5), n2 = H.ins.length;
    H.ins.forEach((dst, q) => {
      const s = this._src(e), g = c.createGain(); s.playbackRate.value = rate * (n2 > 1 ? 1 + (q ? .0013 : -.0013) : 1); const x = v / sqrt(n2); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(x, when + a); let end = when + e.dur / rate / sp + .3;
      if (e.loop) { g.gain.setValueAtTime(x, when + max(a + .001, d)); g.gain.setTargetAtTime(0, when + max(a + .001, d), r / 3); end = when + max(a, d) + r * 2; } s.connect(g); g.connect(dst); D.live.add(s); this._bye(s, [g], () => D.live.delete(s)); s.start(when, q && e.loop ? min(.03 * q, e.dur * .1) : 0); s.stop(end);
    });
  }

  /** Every frame. timeScale 1 = normal; lower slows and muffles; 0 = paused (battle sound mutes, music plays on under a blanket). */
  update(dt, timeScale = 1) {
    this._try(c => {
      dt = clamp(+dt || 0, 0, .25); const ts = Number.isFinite(timeScale) ? max(0, timeScale) : 1;
      if (abs(ts - this.scale) > .004 || (ts < .02) !== (this.scale < .02)) {
        this.scale = ts; const p = ts < .02; this.cents = p ? 0 : ts >= 1 ? 0 : max(-1500, 1200 * Math.log2(ts) * .62); const m = p ? .5 : ts >= 1 ? 1 : pow(ts, .75);
        if (this.bend) this._to(this.bend.offset, this.cents, .12); this._to(this.sfxLP.frequency, ts >= 1 ? 18000 : 500 + 9000 * m, .12); this._to(this.musLP.frequency, ts >= 1 ? 18000 : p ? 1500 : 700 + 9000 * m, .15); this._vols(.06);
      }
      this._music(dt); this.duck *= exp(-dt * 1.6); this.acc += dt; if (this.acc < .1) return; const da = this.acc; this.acc = 0;
      for (const v of this.voices) if (!v.flat && v.dur > .7) { const P = this._place(v.x, v.y, v.z, v.k); v.lev = v.k.vol * P.g * (v.m / v.k.vol / 1); this._to(v.g.gain, v.m * P.g, .08); v.p.set(P.p, .08); if (v.f) this._to(v.f.frequency, P.f, .08); }
      this._vols(); this._bed(); this._amb(da);
      // now and then one distinct far event, so the bed never sounds like a loop
      if (this.scale > .02 && this.b.i > .06 && (this.farT -= da) <= 0) { this.farT = this.rng.u(.7, 3.4) / (.3 + this.b.i); const set = this.bufs[this.rng.pick(['boom2', 'boom3', 'shot5', 'shot6', 'boom1', 'cheer', 'horn'].slice(0, this.b.i > .35 ? 7 : 5))]; if (set && set.length) this._one(this.rng.pick(set), .11 * (.4 + this.b.i) * this.rng.u(.4, 1), this.rng.u(.75, 1.05), this.rng.u(-.9, .9), this.bedBus, 1.1, this.rng.u(260, 1100)); }
    });
  }
}
export { RECIPES, WORLDS };
