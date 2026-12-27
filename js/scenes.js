// The film inside a battle: opening shots, turning points, speech, the objective at the top, yellow
// markers with distances, clocks, the strength of great enemies, and the orders you may call from above.
import { h, fill, icon, n0, clock } from './ui.js';
import { CAST } from './cast.js';
import { FBY } from './factions.js';
import { v3, m4, clamp, lerp } from './math.js';
const { sin, cos, max, min, abs, atan2, hypot, exp } = Math, ez = u => u * u * (3 - 2 * u);
export const face = (who, cls = 'face') => h('div.' + cls, { 'aria-hidden': 'true', style: { backgroundImage: `url(img/c_${who}.webp)`, '--cc': CAST[who].c } });
export const PWN = { heal: ['Mend', 'Restores everyone inside the ring.'], barrage: ['Barrage', 'Fourteen heavy shells over a wide circle.'], meteor: ['Meteor', 'One huge falling rock.'], bolt: ['Lightning', 'One strike, straight down.'], reserve: ['Drop reserves', 'Two fresh squads land where you click.'] };
const read = t => 1.7 + t.length * .056; // how long a line stays up, in seconds

export class Stage {
  constructor(app, b, hud) {
    this.app = app; this.b = b; this.hud = hud; this.M = b.cfg.mission || {}; this.q = []; this.shot = null; this.say = []; this.line = null; this.slow = .3; this.t = 0; this.pins = []; this.key = ''; this.seenMis = null; b.scene = this; b.onscript = a => this.on(a);
    this.bar = h('div.obj.quest', { hidden: true }, this.oT = h('b'), this.oS = h('span'), this.oB = h('div.bon'), this.oC = h('div.tmr.num', { hidden: true })); this.boss = h('div.boss'); this.dots = h('div.dots'); this.pw = h('div.pws'); this.speech = h('div.speech', { hidden: true, onclick: () => this.next() }); this.ttl = h('div.ttl', { hidden: true }); this.veil = h('div.veil'); this.top = h('div.lb.a', { hidden: true }); this.low = h('div.lb.b.talk', { hidden: true }); this.toast = h('div.otoast', { hidden: true });
    hud.el.append(this.dots, this.bar, this.boss, this.speech, this.ttl, this.veil, this.top, this.low, this.toast); hud.dock.insertBefore(this.pw, hud.right); hud.right.prepend(this.pw); hud.el.classList.add('story');
  }
  // ---------------- what the rules tell us ----------------
  on([k, a, c]) {
    if (this.b.film) return; const S = this.app.snd; if (k === 'say') this.say.push([a, c]); else if (k === 'title') { fill(this.ttl, h('b', { text: a }), c && h('span', { text: c })); this.ttl.hidden = false; this.ttl.classList.remove('go'); void this.ttl.offsetWidth; this.ttl.classList.add('go'); this.ttlT = 4.4; S.ui('start'); }
    else if (k === 'shot') this.play([a]); else if (k === 'obj') { const o = (this.M.obj || []).find(o => o.id === a); if (!o) return; const w = { on: 'New objective', done: o.bonus ? 'Bonus earned' : 'Done', fail: 'Missed' }[c]; if (!w || c === 'done' && this.b.over) return; fill(this.toast, h('b', { text: w }), h('span', { text: o.text })); this.toast.className = 'otoast ' + c; this.toast.hidden = false; this.toastT = 3.6; S.ui(c === 'fail' ? 'error' : c === 'on' ? 'order' : 'win'); }
  }
  next() { this.line = null; this.lineT = 0; this.speech.hidden = true; }
  // ---------------- the camera on rails ----------------
  get busy() { return !!this.shot || this.q.length > 0; }
  play(L, end) { if (!L || !L.length) return end && end(); this.q.push(...L); this.end = end || this.end; if (!this.shot) this.cut(); }
  cut() { // on to the next shot, or back to the player
    const s = this.q.shift(), was = this.shot, hud = this.hud, b = this.b; if (!was && s) { const c = b.cam; this.kept = { pos: c.pos.slice(), yaw: c.yaw, pitch: c.pitch }; hud.topEl.hidden = hud.dock.hidden = true; hud.hintEl.hidden = true; if (b.cine) hud.cine(false); hud.topEl.hidden = hud.dock.hidden = true; if (b.ride) b.rideWith(null); hud.drop && hud.drop(); this.top.hidden = this.low.hidden = this.bar.hidden = this.boss.hidden = this.dots.hidden = this.speech.hidden = false; this.bar.hidden = this.boss.hidden = this.dots.hidden = this.speech.hidden = true; }
    this.shot = s || null; this.st = 0; this.fade = 1; this.at = null; if (s) { const w = s.s && CAST[s.s[0]]; fill(this.low, w ? h('p', null, h('b', { style: { color: w.c }, text: w.n }), h('span', { text: s.s[1] })) : h('p'), h('em', { text: 'Click for the next, Esc to skip' })); if (s.title) this.on(['title', ...s.title]); this.hold = max(s.dur || 5, s.s ? read(s.s[1]) : 0); return; }
    const c = b.cam, k = this.kept; if (k) { c.pos = k.pos; c.yaw = k.yaw; c.pitch = k.pitch; c.vel = [0, 0, 0]; c.goal = null; c.fov = .92; } this.kept = null; this.top.hidden = this.low.hidden = true; hud.topEl.hidden = hud.dock.hidden = !!b.clean; this.boss.hidden = this.dots.hidden = false; this.key = ''; const e = this.end; this.end = null; e && e();
  }
  skip(all) { if (all) this.q.length = 0; this.cut(); }
  drive(dt, cam) { // true while a shot holds the camera
    const s = this.shot; if (!s) return false; this.st += dt; if (this.st >= this.hold) { this.cut(); if (!this.shot) return false; return this.drive(0, cam); } const u = ez(min(1, this.st / this.hold)) * .5 + min(1, this.st / this.hold) * .5, G = (x, z) => cam.ground(x, z);
    if (!this.at) this.at = [s.x, G(s.x, s.z), s.z]; const T = [this.at[0], this.at[1] + (s.y ?? 2.2), this.at[2]], a = s.ax + lerp(s.a ?? .3, s.b ?? s.a ?? .3, u), r = lerp(s.r, s.r2 ?? s.r * .94, u), P = [T[0] + sin(a) * r, 0, T[2] + cos(a) * r]; P[1] = max(G(P[0], P[2]) + 1.5, this.at[1] + lerp(s.h, s.h2 ?? s.h, u));
    for (const S of this.b.view.structs.values()) if (S.live && hypot(S.x - P[0], S.z - P[2]) < S.r * .85) P[1] = max(P[1], S.y + (S.bp.top || 6) + 3); cam.pos = P; const d = v3.norm(v3.sub(T, P)); cam.yaw = atan2(d[0], d[2]); cam.pitch = Math.asin(clamp(d[1], -1, 1)); cam.fov = s.fov || (r < 40 ? .62 : .78); cam.goal = null; cam.vel = [0, 0, 0]; this.focus = v3.dist(T, P); this.dof = r < 40 ? .55 : .15; return true;
  }
  // ---------------- every frame ----------------
  frame(dt) {
    const b = this.b, m = b.head && b.head.mis, M = this.M; this.t += dt; if (this.fade > 0) { this.fade = max(0, this.fade - dt * 2.6); this.veil.style.opacity = this.fade; } if (this.ttlT > 0 && (this.ttlT -= dt) <= 0) this.ttl.hidden = true; if (this.toastT > 0 && (this.toastT -= dt) <= 0) this.toast.hidden = true;
    if (this.shot || b.cine || b.clean) { if (!this.shot) { this.bar.hidden = this.boss.hidden = this.dots.hidden = this.speech.hidden = true; } return; }
    if (b.started && !b.paused) { if (this.line && (this.lineT -= dt) <= 0) this.next(); if (!this.line && this.say.length) { const [w, t] = this.line = this.say.shift(), C = CAST[w] || CAST.you; this.lineT = read(t) + (this.say.length ? 0 : .8); fill(this.speech, face(w), h('div', null, h('b', { style: { color: C.c }, text: C.n }), h('p', { text: t }))); this.speech.classList.remove('in'); void this.speech.offsetWidth; this.speech.classList.add('in'); this.app.snd.ui('tick'); } } this.speech.hidden = !this.line; this.dots.hidden = this.boss.hidden = false; this.bar.hidden = !m; if (!m) return;
    // the one thing to do now, and how far away it is
    const live = (M.obj || []).map((o, i) => ({ ...o, st: m.obj[i] ? m.obj[i][1] : 0 })), main = live.find(o => o.st === 1 && !o.bonus), P = b.cam.pos, near = {}; for (const k of m.marks) { const o = M.marks[k[2]].obj, d = hypot(k[0] - P[0], k[1] - P[2]); if (o) near[o] = min(near[o] ?? 1e9, d); }
    const secs = m.timer && m.timer[0] > 0 ? m.timer : null, key = JSON.stringify([m.obj, secs, main && near[main.id] !== undefined ? near[main.id] / 5 | 0 : 0, b.started, b.head.teams.map(t => t[0])]); if (key !== this.key) { this.key = key; const d = main && near[main.id]; this.oT.textContent = b.over ? (b.head.winner === 0 ? 'The field is yours' : 'The field is lost') : main ? main.text : 'Hold on'; this.oS.textContent = !b.started ? 'Set up your army, then press Begin.' : (d !== undefined ? n0(d) + ' m away.  ' : '') + this.count(); fill(this.oB, live.filter(o => o.bonus && o.st > 0 || !o.bonus && o.st === 1 && o !== main).map(o => h('i.' + ['', 'on', 'ok', 'no'][o.st], { text: (o.bonus ? 'Bonus: ' : 'Also: ') + o.text }))); this.oC.hidden = !secs; if (secs) { fill(this.oC, h('span', { text: secs[1] }), h('b', { text: clock(secs[0]) })); this.oC.classList.toggle('hot', secs[0] < 20); } }
    // great enemies and places
    const bk = JSON.stringify(m.bars); if (bk !== this.bk) { this.bk = bk; fill(this.boss, (M.bars || []).map((q, i) => m.bars[i] === null || m.bars[i] <= 0 ? null : h('div' + (q.own ? '.own' : ''), null, h('span', { text: q.t }), h('i', { style: { '--v': m.bars[i] * 100 + '%' } })))); }
    const pk = JSON.stringify([m.pw, m.cd > 0 ? 1 : 0, b.tool && b.tool.k === 'power' && b.tool.id, b.started, b.over]); if (pk !== this.pk) { this.pk = pk; fill(this.pw, b.cfg.teams[b.me].ctrl === 'you' && !b.over && Object.keys(PWN).filter(k => m.pw[k]).map(k => h('button.btn' + (b.tool && b.tool.k === 'power' && b.tool.id === k ? '.on' : ''), { disabled: !b.started || m.cd > 0, title: PWN[k][1], onclick: () => { this.hud.use({ k: 'power', id: k, team: b.me }); this.pk = ''; } }, PWN[k][0], h('b.num', { text: '×' + m.pw[k] })))); }
    // markers
    const W = innerWidth, H = innerHeight; while (this.pins.length < m.marks.length) { const e = h('div.dot', null, h('span.num')); this.pins.push(e); this.dots.append(e); } this.pins.forEach((e, i) => { const k = m.marks[i]; e.hidden = !k || b.over; if (e.hidden) return; const g = M.marks[k[2]], y = b.cam.ground(k[0], k[1]) + 5, p = m4.xf(b.R.VP, [k[0], y, k[1]]), w = p[3]; let x = (p[0] / abs(w || 1) * .5 + .5) * W, z = (.5 - p[1] / abs(w || 1) * .5) * H, off = w < .1 || x < 30 || x > W - 30 || z < 130 || z > H - 60; if (w < .1) z = H; if (off) { x = clamp(x, 34, W - 34); z = clamp(z, 140, H - 250); } const minor = g.obj && main && g.obj !== main.id; e.className = 'dot' + (minor ? ' min' : '') + (off ? ' off' : ''); e.style.transform = `translate(${x | 0}px,${z | 0}px)`; const d = hypot(k[0] - P[0], y - P[1], k[1] - P[2]), tx = `${g.t ? g.t + ', ' : ''}${n0(d)} m`; if (e.lastChild.textContent !== tx && (this.t * 6 | 0) !== e.tk) { e.tk = this.t * 6 | 0; e.lastChild.textContent = tx; } });
  }
  count() { const b = this.b, T = b.cfg.teams, a = [0, 0]; b.head.teams.forEach((t, i) => a[(T[i].side ?? i) === (T[b.me].side ?? b.me) ? 0 : 1] += t[0]); return `${n0(a[0])} of yours stand, ${n0(a[1])} of theirs.`; }
}
