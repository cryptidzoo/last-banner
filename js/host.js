// Talks to the rules, in a worker when the browser allows one and on the page otherwise.
import { SimCore, unpack } from './simcore.js';
export class Host {
  constructor(cfg, useWorker = true) {
    this.cfg = cfg; this.free = []; this.wait = []; this.id = 0; this.core = null; this.w = null; this.dead = false; this.ms = 0;
    this.ready = new Promise((ok, no) => {
      const inline = () => { if (this.dead) return; if (this.w) { this.w.terminate(); this.w = null; } try { this.core = new SimCore(cfg); if (cfg.load) this.core.run(cfg.load); const r = this.core.init(); unpack(r.snap); ok(r); } catch (e) { no(e); } };
      if (!useWorker || typeof Worker === 'undefined') { setTimeout(inline, 0); return; }
      let done = false; const bail = () => { if (!done) { done = true; inline(); } };
      try { this.w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); } catch { bail(); return; }
      const tm = setTimeout(bail, 15000 + (cfg.load ? cfg.load.to * 60 : 0)); this.w.onerror = () => { clearTimeout(tm); if (!done) bail(); else if (this.onfail) this.onfail('worker stopped'); };
      this.w.onmessage = e => { const m = e.data; if (m.k === 'init') { if (done) return; done = true; clearTimeout(tm); unpack(m.r.snap); ok(m.r); } else if (m.k === 'step') { this.ms = this.ms * .9 + m.r.ms * .1; this.max = Math.max(this.max || 0, m.r.ms); const f = this.wait.shift(); f && f(unpack(m.r)); } else if (m.k === 'prog') this.onprog && this.onprog(m.v); else if (m.k === 'err') { if (!done) bail(); else { console.error(m.msg); this.onfail && this.onfail(m.msg); } } };
      this.w.postMessage({ k: 'init', cfg, id: 0 });
    });
  }
  // ask for one step; cb receives the snapshot
  step(cmds, cb) { if (this.w) { this.wait.push(cb); const buf = this.free.pop(); this.w.postMessage({ k: 'step', cmds, buf, id: ++this.id }, buf ? [buf] : []); } else if (this.core) { const t = performance.now(), r = this.core.step(cmds, this.free.pop()); this.ms = this.ms * .9 + (performance.now() - t) * .1; cb(unpack(r)); } }
  recycle(p) { if (p && p.buf && this.free.length < 4) this.free.push(p.buf); }
  stop() { this.dead = true; if (this.w) this.w.terminate(); this.w = null; this.core = null; }
}
