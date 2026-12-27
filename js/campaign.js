// The army you keep: squads with names, losses and experience, what you can buy for them, and how a
// story battle is put together and paid out. Plain data in, plain data out; the screens are in campui.js.
import { FBY, ROLES, rolesOf } from './factions.js';
import { MAPS, zonesOf, nearFor } from './maps.js';
import { deploy, tiOf, costOf, muster } from './game.js';
import { MISSIONS, callAllies, roles, P } from './story.js';
import { store } from './ui.js';
const { min, max, round, floor, ceil } = Math;
export const RANKS = ['Fresh', 'Blooded', 'Seasoned', 'Veteran', 'Honoured', 'Legendary'], XP = [0, 50, 140, 280, 480, 760];
export const lvlOf = xp => { let l = 0; while (l < 5 && xp >= XP[l + 1]) l++; return l; };
export const DIFF = [{ id: 0, n: 'Squire', t: 'Gentler enemies, and your army heals faster.', foe: .78, own: 1.15, heal: .45 }, { id: 1, n: 'Knight', t: 'The way it was meant to be fought.', foe: 1, own: 1, heal: .3 }, { id: 2, n: 'Paramount', t: 'Stronger enemies, dearer mistakes.', foe: 1.22, own: 1, heal: .15 }];
// permanent choices, three schools of four; each needs the one before it
export const DOCTRINE = [
  { n: 'Sword', t: 'Hit first, hit harder', L: [{ id: 's1', n: 'Honed steel', t: 'All squads hit 6% harder.' }, { id: 's2', n: 'Lead from the front', t: 'Your captain hits and endures 25% more.' }, { id: 's3', n: 'The long rifle', t: 'Ranged squads hit 12% harder.' }, { id: 's4', n: 'Oath of the hall', t: 'All squads hit another 10% harder.' }] },
  { n: 'Shield', t: 'Bring them home', L: [{ id: 'h1', n: 'Layered plate', t: 'All squads take 6% less harm.' }, { id: 'h2', n: 'Field surgeons', t: 'A quarter more of the fallen return after each battle.' }, { id: 'h3', n: 'Mending rite', t: 'Two more uses of Mend in every battle.' }, { id: 'h4', n: 'Unbroken line', t: 'All squads take another 10% less harm.' }] },
  { n: 'Hammer', t: 'Bring more of everything', L: [{ id: 'm1', n: 'Engineers', t: '400 more supplies in every battle.' }, { id: 'm2', n: 'Orbital battery', t: 'One more barrage and one meteor in every battle.' }, { id: 'm3', n: 'Deeper holds', t: 'Room for 900 points more in every battle.' }, { id: 'm4', n: 'Drop reserves', t: 'Twice a battle, drop two fresh squads anywhere.' }] },
];
export const DOC = Object.fromEntries(DOCTRINE.flatMap((b, k) => b.L.map((d, i) => [d.id, { ...d, k, i, need: i ? b.L[i - 1].id : null, cost: i + 1 }])));
const NAMES = ['First Lamp', 'Hollow Oak', 'Ninth Bell', 'Long Lane', 'Cold Anvil', 'Grey Heron', 'Last Loaf', 'River Gate', 'Broken Wheel', 'White Hart', 'Quiet Street', 'Salt Stair', 'Three Crows', 'Winter Rose', 'Red Lantern', 'Old Mill', 'Far Acre', 'Iron Thistle', 'Low Bridge', 'Blue Door', 'Kingfisher', 'Green Man', 'Stone Bee', 'Open Hand', 'Black Kettle', 'Morning Star', 'Drowned Bell', 'High Meadow', 'Barley Moon', 'Second Wind', 'Copper Fox', 'Steady Eye', 'Tall Candle', 'Wren Hall', 'Dusty Road', 'Bright Nail', 'Good Rope', 'Late Swallow', 'Deep Well', 'Plain Truth'];
export const typeOf = (types, f, q) => types[tiOf(f, q.role)];
export const recruit = (c, types, role, n) => { const t = types[tiOf(c.f, role)], used = new Set(c.squads.map(q => q.name)), free = NAMES.filter(x => !used.has(x)), k = c.nid++; const q = { id: k, role, n: n ?? t.n, xp: 0, kills: 0, fought: 0, name: free.length ? free[(k * 17 + (c.seed || 0)) % free.length] : NAMES[k % NAMES.length] + ' ' + (floor(k / NAMES.length) + 1), on: 1 }; c.squads.push(q); return q; };
export const healCost = (types, f, q) => { const t = typeOf(types, f, q); return q.n >= t.n ? 0 : max(5, round(t.cost * (1 - q.n / t.n) * .55)); };
export const hasDoc = (c, id) => !!(c.doc && c.doc[id]);
export const armyPts = (types, c, L = c.squads.filter(q => q.on)) => L.reduce((a, q) => a + (q.role === 'hero' ? 0 : typeOf(types, c.f, q).cost), 0);
// ---------------- the story ----------------
export function newStory(types, diff, seed) { const c = { v: 1, kind: 'story', f: 'valor', diff, seed, nid: 1, squads: [], merit: 200, pts: 1, doc: {}, flags: {}, un: ['line'], at: 0, done: {}, log: [], tot: { lost: 0, kills: 0, tm: 0 } }; for (const r of ['hero', 'line', 'line', 'line', 'assault', 'assault', 'elite', 'elite']) recruit(c, types, r); c.squads[0].name = 'Edric Hale'; c.squads[0].xp = 60; return c; }
export const heroName = c => c.flags.hale ? 'Ysolt Hale' : 'Edric Hale';
export const capOf = (c, M) => M.size + (hasDoc(c, 'm3') ? 900 : 0);
const mods = (c, t, q, D) => { let pw = 1 + lvlOf(q.xp) * .06, tg = 1 + lvlOf(q.xp) * .06; if (hasDoc(c, 's1')) pw *= 1.06; if (hasDoc(c, 's4')) pw *= 1.1; if (hasDoc(c, 'h1')) tg *= 1.06; if (hasDoc(c, 'h4')) tg *= 1.1; if (hasDoc(c, 's3') && t.w.length) pw *= 1.12; if (q.role === 'hero' && hasDoc(c, 's2')) { pw *= 1.25; tg *= 1.25; } tg *= D.own; return [round(pw * 1000) / 1000, round(tg * 1000) / 1000]; };
export const nearOf = (map, dist) => nearFor(zonesOf(MAPS[map]).half, dist);
// lines the kept squads up in front of a point and ties each one to its place in the roster
export function lineup(types, c, map, near, D, start) {
  const Z = zonesOf(MAPS[map]), A = { x: Z.zones[0].x * near, z: Z.zones[0].z * near }, B = { x: Z.zones[1].x * near, z: Z.zones[1].z * near }; let z = A; if (start) { const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz); z = { x: A.x + dx * start[1] - dz / d * (start[2] || 0), z: A.z + dz * start[1] + dx / d * (start[2] || 0) }; } const L = c.squads.filter(q => q.on && q.n > 0), by = {}; for (const q of L) (by[q.role] || (by[q.role] = [])).push(q); const yaw = Math.atan2(B.x - z.x, B.z - z.z);
  return deploy({ half: Z.half, zones: [z] }, 0, c.f, L.map(q => q.role), yaw).map(s => { const r = types[s[2]].role, q = by[r].shift(), [pw, tg] = mods(c, types[s[2]], q, D); return [...s, q.n, { rid: q.id, lvl: lvlOf(q.xp), pw, tg, tag: q.role === 'hero' ? 'hero' : undefined }]; });
}
const scale = (a, D) => { if (a[0] === 'spawn' && a[1] !== 0) { const o = { ...(a[4] || {}) }, foe = a[1] === 1 || a[1] === 3; if (foe) { o.tg = round((o.tg || 1) * D.foe * 1000) / 1000; o.pw = round((o.pw || 1) * (1 + (D.foe - 1) * .7) * 1000) / 1000; } return [a[0], a[1], a[2], a[3], o]; } if (a[0] === 'gen' && a[2] && a[1] !== 0 && a[1] !== 2) return ['gen', a[1], { ...a[2], pool: round((a[2].pool || 0) * D.foe), skill: D.id === 2 ? 2 : a[2].skill }]; return a; };
export function storyBattle(types, c, M) {
  const D = DIFF[c.diff], near = nearOf(M.map, M.dist), al = callAllies(c.flags), m = JSON.parse(JSON.stringify(M.m)), third = M.teams && M.teams.length === 1 && M.teams[0].side === 0; let sideN = 0;
  const swap = L => L.flatMap(a => { if (a[0] !== 'ally') return [scale(a, D)]; const q = al[sideN++]; if (!q) return []; const u = sideN % 2 ? 120 : -120, R = roles(q.r); if (q.h) R.unshift('hero'); return [['title', FBY[q.f].name, 'Answers your call'], ['spawn', 0, R, P(.04, u), { f: q.f, go: P(.5, u * .5), wide: 5 }], ['say', q.who, q.t]]; });
  m.setup = swap(m.setup || []); for (const t of m.trig) t.do = swap(t.do); m.near = near; m.me = 0; const pw = m.powers || (m.powers = {}); if (hasDoc(c, 'h3')) pw.heal = (pw.heal || 0) + 2; if (hasDoc(c, 'm2')) { pw.barrage = (pw.barrage || 0) + 1; pw.meteor = (pw.meteor || 0) + 1; } if (hasDoc(c, 'm4')) pw.reserve = 2; m.intro = M.intro;
  if (M.id === 'm13') m.intro = M.intro; const teams = [{ faction: c.f, ctrl: 'you', side: 0, auto: true, bot: false }, { faction: M.foe, ctrl: 'ai', side: 1, auto: true, bot: false }, ...(M.teams || []).map(t => ({ faction: t.f, ctrl: 'ai', side: t.side, auto: true, bot: false }))];
  return { map: M.map, seed: (c.seed * 31 + c.at * 977 + (c.tries || 0) * 13) >>> 0, mode: 'camp', camp: { kind: 'story', id: M.id }, me: 0, teams, sky: M.sky, caps: M.caps, purse: [M.sup + (hasDoc(c, 'm1') ? 400 : 0), ...teams.slice(1).map(() => null)], maxSq: 90, mission: m, start: lineup(types, c, M.map, near, D, M.start) };
}
// what a finished battle does to the roster. r: {won, roll, tm, kills, lost, obj}
export function settle(types, c, r, o = {}) {
  const D = DIFF[c.diff ?? 1], out = { rows: [], up: 0, lost: 0, back: 0, gone: [] }, by = new Map((r.roll || []).map(q => [q[0], q])); const keep = D.heal + (hasDoc(c, 'h2') ? .25 : 0) + (o.keep || 0);
  for (const q of c.squads) { const w = by.get(q.id); if (!w) continue; const t = typeOf(types, c.f, q), n0 = q.n, dead = max(0, n0 - w[1]); let back = round(dead * keep); if (q.role === 'hero') back = dead; else if (w[1] <= 0 && n0 > 2) back = max(back, r.won ? 1 : 0); const n = min(t.n, w[1] + back), l0 = lvlOf(q.xp); q.xp += round((r.won ? 26 : 12) + w[2] * (t.n > 1 ? 1.6 : .55) * (90 / max(40, t.cost)) * 2); q.kills += w[2]; q.fought++; const l1 = lvlOf(q.xp); out.lost += dead - back; out.back += back; if (l1 > l0) out.up++; out.rows.push({ id: q.id, role: q.role, name: q.name, n0, n, max: t.n, k: w[2], l0, l1 }); q.n = n; }
  out.gone = c.squads.filter(q => q.n <= 0); c.squads = c.squads.filter(q => q.n > 0); if (c.tot) { c.tot.lost += out.lost; c.tot.kills += r.kills || 0; c.tot.tm += r.tm || 0; } out.rows.sort((a, b) => (b.role === 'hero') - (a.role === 'hero') || b.k - a.k); return out;
}
export function storyWon(types, c, M, r) { // pays out and opens the next battle
  const first = !c.done[M.id], bonus = (r.obj || []).filter(o => { const d = M.m.obj.find(q => q.id === o[0]); return d && d.bonus && o[1] === 2; }).length, stars = 1 + (bonus ? 1 : 0) + (r.left > .6 ? 1 : 0), pay = { merit: first ? M.pay.merit : round(M.pay.merit * .3), pts: first ? 1 + (bonus ? 1 : 0) : 0, squads: [], stars, bonus }; c.merit += pay.merit; c.pts += pay.pts; c.done[M.id] = max(c.done[M.id] || 0, stars);
  if (first) { for (const s of M.pay.squads) { const q = recruit(c, types, s); q.on = 0; pay.squads.push(q); } for (const u of M.pay.unlock) if (!c.un.includes(u)) c.un.push(u); for (const s of M.pay.squads) if (!c.un.includes(s)) c.un.push(s); if (M.flag) c.flags[M.flag] = 1; if (M.bonusFlag && (r.obj || []).some(o => o[0] === M.bonusFlag[0] && o[1] === 2)) c.flags[M.bonusFlag[1]] = 1; if (M.hero) { c.flags.hale = 1; const q = c.squads.find(q => q.role === 'hero'); if (q) { q.name = 'Ysolt Hale'; q.xp = round(q.xp * .7); q.kills = 0; q.fought = 0; } } c.at = max(c.at, MISSIONS.indexOf(M) + 1); } c.tries = 0; return pay;
}
export const choose = (c, M, o) => { c.flags[o.flag] = 1; c.merit = max(0, c.merit + (o.merit || 0)); c.log.push([M.id, o.id]); };
// a small paid battle between chapters, for merit and practice
export function patrol(types, c, k) {
  const M = MISSIONS[min(c.at, MISSIONS.length - 1)], act = M.act, L = MAPS.filter(m => m.i < 200 && m.size < 3), map = L[(c.seed + (c.pat || 0) * 37 + k * 71) % L.length], foes = ['compact', 'eclipse', 'zephyr', 'thorn', 'reef', 'tide', 'puppet', 'salt', 'vitrine', 'basalt', 'gale'], foe = foes[(c.seed + (c.pat || 0) * 5 + k * 3) % foes.length], pts = [1500, 2600, 3900, 5200, 7000][act] * [.75, 1, 1.35][k], D = DIFF[c.diff], dist = 170, near = nearOf(map.i, dist), size = [2200, 3400, 5000, 6500, 9000][act];
  const pat = { id: 'patrol' + k, n: map.name, map: map.i, foe, kind: ['Light patrol', 'Patrol', 'Hard patrol'][k], size, sup: 400, merit: round([120, 190, 270][k] * (1 + act * .45)), k }; pat.cfg = () => { const R = muster(foe, pts, k + 3), Z = zonesOf(map), z = Z.zones.map(v => ({ x: v.x * near, z: v.z * near })), S = deploy({ half: Z.half, zones: z }, 1, foe, R).map(s => [...s, null, { tg: D.foe, pw: 1 + (D.foe - 1) * .7 }]); return { map: map.i, seed: (c.seed * 7 + (c.pat || 0) * 101 + k) >>> 0, mode: 'camp', camp: { kind: 'patrol', k, merit: pat.merit }, me: 0, maxSq: 90, teams: [{ faction: c.f, ctrl: 'you', side: 0, auto: true, bot: false }, { faction: foe, ctrl: 'ai', side: 1, auto: true, bot: false, gen: { style: ['balanced', 'onslaught', 'encircle', 'bulwark'][(c.pat || 0) % 4], skill: 1, pool: round(pts * .15), flow: 12 } }], purse: [400 + (hasDoc(c, 'm1') ? 400 : 0), null], mission: { std: 1, near, me: 0, obj: [{ id: 'win', text: 'Defeat the enemy army' }], trig: [{ if: [['dead', 1]], do: [['win']] }, { if: [['dead', 0]], do: [['lose', 'Your army has been broken.']] }], powers: { heal: 1 + (hasDoc(c, 'h3') ? 2 : 0), barrage: 1 + (hasDoc(c, 'm2') ? 1 : 0), meteor: hasDoc(c, 'm2') ? 1 : 0, reserve: hasDoc(c, 'm4') ? 2 : 0 }, setup: [] }, start: [...lineup(types, c, map.i, near, D), ...S] }; }; return pat;
}
export const saveCamp = c => store.set('camp_' + c.kind, c), loadCamp = k => { const c = store.get('camp_' + k, null); return c && c.v === 1 && FBY[c.f] && Array.isArray(c.squads) ? c : null; };
// may another squad join the line for the next battle?
export function fit(types, c, cap) { // drops the last squads until the army fits
  let n = 0; for (const q of c.squads) { if (!q.on) continue; const v = q.role === 'hero' ? 0 : typeOf(types, c.f, q).cost; if (n + v > cap) q.on = 0; else n += v; } return n;
}
export { rolesOf, costOf };
