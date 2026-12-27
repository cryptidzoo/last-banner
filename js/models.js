// Turns a unit's model description into ready meshes and animation. Kits live in kits/<faction>.js and
// return, per role, {rig, build(b), ...}. See kits/README.md for the conventions.
import { MB, MAT, FLAG } from './mesh.js';
import { bakeHumanoid, HB } from './rig.js';
import { bakeVehicle, bakeFlyer, bakeMount, bakeLegs } from './rig2.js';
import { capeChain } from './parts.js';
import { quat, v3 } from './math.js';

// Merge nearby vertices of the same bone and material: a cheap far-away version of any model.
export function cluster(m, c) {
  const n = m.verts, f = new Float32Array(m.vb), u = new Uint8Array(m.vb), i8 = new Int8Array(m.vb), map = new Map(), rep = new Int32Array(n), G = [];
  for (let i = 0; i < n; i++) { const x = f[i * 7], y = f[i * 7 + 1], z = f[i * 7 + 2], k = Math.floor(x / c) + ',' + Math.floor(y / c) + ',' + Math.floor(z / c) + ',' + u[i * 28 + 16] + ',' + u[i * 28 + 19]; let g = map.get(k); if (g === undefined) { g = G.length; map.set(k, g); G.push({ i, n: 0, x: 0, y: 0, z: 0, a: 0, b: 0, c: 0 }); } const q = G[g]; q.n++; q.x += x; q.y += y; q.z += z; q.a += i8[i * 28 + 12]; q.b += i8[i * 28 + 13]; q.c += i8[i * 28 + 14]; rep[i] = g; }
  const vb = new Uint8Array(G.length * 28), F = new Float32Array(vb.buffer), I8 = new Int8Array(vb.buffer); G.forEach((q, j) => { vb.set(u.subarray(q.i * 28, q.i * 28 + 28), j * 28); F[j * 7] = q.x / q.n; F[j * 7 + 1] = q.y / q.n; F[j * 7 + 2] = q.z / q.n; const l = Math.hypot(q.a, q.b, q.c); if (l > q.n * 20) { I8[j * 28 + 12] = q.a / l * 127; I8[j * 28 + 13] = q.b / l * 127; I8[j * 28 + 14] = q.c / l * 127; } });
  const out = [], seen = new Set(); for (let t = 0; t < m.count; t += 3) { const a = rep[m.ib[t]], b = rep[m.ib[t + 1]], d = rep[m.ib[t + 2]]; if (a === b || b === d || a === d) continue; const s = Math.min(a, b, d), r = s === a ? [a, b, d] : s === b ? [b, d, a] : [d, a, b], k = r[0] + ',' + r[1] + ',' + r[2]; if (seen.has(k)) continue; seen.add(k); out.push(...r); }
  return { vb: vb.buffer, ib: new Uint32Array(out), count: out.length, verts: G.length, radius: m.radius };
}
const UPPER = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 16, 17, 18, 19, 20, 21, 22, 23]);
export function compile(spec, lodsWanted = [0, 1, 2, 3]) {
  let anim, k = spec.k || (spec.D ? spec.D.k : 1), chain = 0, pivot = [0, 0, 0, 0], aim;
  if (spec.rig === 'h') { anim = bakeHumanoid(spec.D, spec.stance, spec.anim || {}); chain = capeChain(spec.D); }
  else if (spec.rig === 'v') { anim = bakeVehicle(spec.V); const t = spec.V.turret || [0, 0, 0], b = spec.V.barrel || t; pivot = [t[0], t[2], b[2], b[1]]; }
  else if (spec.rig === 'f') { anim = bakeFlyer(spec.F); const t = spec.F.turret || [0, 0, 0]; pivot = [t[0], t[2], t[2], t[1]]; }
  else if (spec.rig === 'm') { anim = bakeLegs(spec.L); const t = spec.L.turret || [0, 0, 0], b = spec.L.barrel || t; pivot = [t[0], t[2], b[2], b[1]]; }
  else if (spec.rig === 'q') anim = bakeMount(spec.Q);
  let radius = 0; const lods = lodsWanted.map(q => { const b = new MB(q); if (spec.rig === 'h') b.scale(k); spec.build(b); if (spec.twist) for (let i = 0; i < b.at.length; i += 10) if (UPPER.has(b.at[i])) b.at[i + 4] |= FLAG.TWIST; return b.build(); });
  // size from the aiming pose
  let h = 0; { const m = lods[lods.length - 1], f = new Float32Array(m.vb), u = new Uint8Array(m.vb), c = anim.clips[3] || anim.clips[0], row = c.row; for (let i = 0; i < m.verts; i++) { const b = u[i * 28 + 16], o = row * anim.w * 4 + b * 8, q = [anim.data[o], anim.data[o + 1], anim.data[o + 2], anim.data[o + 3]], p = quat.rot(q, [f[i * 7], f[i * 7 + 1], f[i * 7 + 2]]), X = p[0] + anim.data[o + 4], Y = p[1] + anim.data[o + 5], Z = p[2] + anim.data[o + 6]; if (Y > h) h = Y; const r = Math.hypot(X, Y - h * .3, Z); if (r > radius) radius = r; } }
  if (lods.length === 4) { const src = lods[3]; lods[3] = cluster(src, h * (spec.rig === 'h' ? .042 : .055)); lods.push(cluster(src, h * (spec.rig === 'h' ? .085 : .11))); }
  // muzzles: [{b:bone, p:[local], t: turret?}] -> model space in the aiming pose
  const c = anim.clips[3] || anim.clips[0], muz = (spec.muz || []).map(m => { const o = c.row * anim.w * 4 + m.b * 8, q = [...anim.data.slice(o, o + 4)], s = spec.rig === 'h' ? k : 1, p = v3.add(quat.rot(q, v3.mul(m.p, s)), [...anim.data.slice(o + 4, o + 7)]); return { p, tw: spec.twist || m.t ? 1 : 0, g: m.g || 0 }; });
  return { lods, anim, pivot, chain, radius: Math.min(radius, h * 1.6 + 2), height: h, muz, flex: k, k, rig: spec.rig, two: spec.two };
}
const kits = {};
export function registerKit(id, kit) { kits[id] = kit; }
export function kitOf(id) { return kits[id]; }
export function specFor(fid, role) { const K = kits[fid]; return K && K[role] ? K[role]() : null; }
