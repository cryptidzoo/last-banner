// Runs the rules one step at a time and packs what the picture needs into flat arrays. The same code
// runs in a worker (normal play) or on the page (fallback and tests).
import { Sim, EV } from './sim.js';
import { MAPS, generate, spreadOf } from './maps.js';
import { FACTIONS, unitTypes, extraTypes } from './factions.js';

export const allTypes = () => { const out = []; for (const F of FACTIONS) out.push(...unitTypes(F.id)); out.push(...extraTypes()); out.forEach((t, i) => t.ti = i); return out; };
export const SQ = 18;                                            // numbers per squad in a snapshot
export const FL = { ALIVE: 1, SHIELD: 2, BURN: 4, STUN: 8, CLOAK: 16, POST: 32, FLEE: 64, CHARGE: 128 };
const ORDER = { none: 0, move: 1, amove: 2, attack: 3, hold: 4 };

export class SimCore {
  // cfg: {map, seed, teams:[{faction, side, ai, name}], caps, goal, wave}
  constructor(cfg) {
    this.cfg = cfg; this.T = generate(MAPS[cfg.map], { outer: false, area: cfg.area, place: cfg.place }); this.types = allTypes(); this.sim = new Sim(this.T, { ...cfg, types: this.types });
    if (cfg.caps) { const h = this.T.fs * spreadOf(this.T), P = cfg.caps === 3 ? [[-.45, 0], [0, 0], [.45, 0]] : [[0, 0], [-.5, -.18], [.5, .18], [-.28, .34], [.28, -.34]]; for (const [a, b] of P.slice(0, cfg.caps)) { const s = this.dry(a * h, b * h); this.sim.caps.push({ x: s[0], z: s[1], r: 22, own: -1, v: 0 }); } }
  }
  dry(x, z) { const s = this.sim; for (let r = 0; r < 60; r += 4) for (let a = 0; a < 8; a++) { const X = x + Math.round(Math.cos(a * .785) * r), Z = z + Math.round(Math.sin(a * .785) * r); if (s.nav[s.cell(X, Z)] && s.block[s.cell(X, Z)] < 0) return [X, Z]; } return [x, z]; }
  structDesc(st) { return { id: st.id, team: st.team, kind: st.kind, x: st.x, y: st.y, z: st.z, rot: st.rot, dead: st.dead.slice(), left: st.left, n0: st.n0 }; }
  // plays a saved list of orders [[tick, orders]...] at full speed up to a tick. chk: [tick, fingerprint] from when it was saved
  run({ log, to, chk }, prog) { const s = this.sim; let i = 0; this.same = true; while (s.tick < to) { while (i < log.length && log[i][0] <= s.tick) i++; if (i < log.length && log[i][0] === s.tick + 1) for (const c of log[i++][1]) s.cmd(c); s.step(); s.ev.length = 0; if (chk && s.tick === chk[0]) this.same = s.hash() === chk[1]; if (prog && s.tick % 100 === 0) prog(s.tick / to); } }
  init() { const s = this.sim; return { same: this.same ?? true, structs: s.structs.filter(q => !q.gone).map(q => this.structDesc(q)), caps: s.caps.map(c => ({ ...c })), ground: s.ground.slice(), hq: s.teams.map(t => t.hq ?? -1), intro: s.mis ? (s.mis.idle(), s.mis.scene(s.mis.m.intro)) : null, snap: this.pack() }; }
  step(cmds, buf) { const s = this.sim; if (cmds) for (const c of cmds) s.cmd(c); s.step(); return this.pack(buf); }
  pack(buf) {
    const s = this.sim, n = s.n, bytes = n * (24 + 4 + 6 + 3) + 16; if (!buf || buf.byteLength < bytes) buf = new ArrayBuffer(Math.ceil(bytes * 1.25 / 4) * 4 + 1024);
    const F = new Float32Array(buf, 0, n * 6), I = new Int32Array(buf, n * 24, n), U = new Int16Array(buf, n * 28, n * 3), B = new Uint8Array(buf, n * 34, n * 3); F.set(s.x.subarray(0, n), 0); F.set(s.y.subarray(0, n), n); F.set(s.z.subarray(0, n), n * 2); F.set(s.yaw.subarray(0, n), n * 3); F.set(s.aim.subarray(0, n), n * 4); I.set(s.actT.subarray(0, n)); B.set(s.act.subarray(0, n), 0); B.set(s.team.subarray(0, n), n);
    for (let i = 0; i < n; i++) { const t = s.types[s.type[i]], q = s.squad[i] >= 0 ? s.squads[s.squad[i]] : null; F[n * 5 + i] = s.hp[i] / t.hp; U[i] = s.type[i]; U[n + i] = s.gen[i]; U[n * 2 + i] = s.squad[i]; B[n * 2 + i] = s.alive[i] ? 1 | (s.sh[i] > 0 ? 2 : 0) | (s.burn[i] > 0 ? 4 : 0) | (s.stun[i] > 0 ? 8 : 0) | (q && q.actk === 'cloak' ? 16 : 0) | (s.struct[i] >= 0 || s.wup[i] ? 32 : 0) | (q && q.flee > 0 ? 64 : 0) | (q && (q.actk === 'charge' || q.mode === 'charge') ? 128 : 0) : 0; }
    let c = 0; for (const q of s.squads) if (!q.dead) c++; const S = new Float32Array(c * SQ); let o = 0; for (const q of s.squads) { if (q.dead) continue; const t = s.types[q.type]; S[o] = q.id; S[o + 1] = q.team; S[o + 2] = q.type; S[o + 3] = q.m.length; S[o + 4] = q.n0; S[o + 5] = q.mx ?? q.x; S[o + 6] = q.mz ?? q.z; S[o + 7] = q.mor; S[o + 8] = q.flee > 0 ? 1 : 0; S[o + 9] = ORDER[q.order] || 0; S[o + 10] = q.cd > 0 ? q.cd / t.ab.cd : 0; S[o + 11] = q.auto ? 1 : 0; S[o + 12] = q.ox; S[o + 13] = q.oz; S[o + 14] = q.kills; S[o + 15] = s.tick - q.engaged < 30 && s.started ? 1 : 0; S[o + 16] = q.rid; S[o + 17] = q.lvl; o += SQ; }
    const ev = s.ev.slice(); s.ev.length = 0; for (const e of ev) if (e[0] === EV.STRUCT && !e[2]) e[3] = this.structDesc(s.structs[e[1]]);
    const out = { tick: s.tick, n, buf, S, ev, started: s.started, over: s.over, winner: s.winner, teams: s.teams.map(t => [t.alive, t.kills, t.lost, t.power, t.score, t.dmg, t.pool ? t.pool.length : 0, Math.floor(t.sup ?? 0)]), caps: s.caps.length ? s.caps.map(k => [k.own, k.v]) : null }; if (s.tick % 20 === 0) out.hash = s.hash(); s.teams.forEach((t, i) => { out.teams[i][8] = t.gen ? t.gen.status() : 0; }); if (s.mis) out.mis = s.mis.status(); if (s.rule) out.rule = s.rule.status(); if (s.over) out.roll = s.squads.filter(q => q.rid).map(q => [q.rid, q.dead ? 0 : q.m.length, q.kills]); return out;
  }
}
// reading side: gives names to the flat arrays
export function unpack(p) { const n = p.n, b = p.buf; p.x = new Float32Array(b, 0, n); p.y = new Float32Array(b, n * 4, n); p.z = new Float32Array(b, n * 8, n); p.yaw = new Float32Array(b, n * 12, n); p.aim = new Float32Array(b, n * 16, n); p.hp = new Float32Array(b, n * 20, n); p.actT = new Int32Array(b, n * 24, n); p.type = new Uint16Array(b, n * 28, n); p.gen = new Uint16Array(b, n * 30, n); p.squad = new Int16Array(b, n * 32, n); p.act = new Uint8Array(b, n * 34, n); p.team = new Uint8Array(b, n * 35, n); p.fl = new Uint8Array(b, n * 36, n); return p; }
