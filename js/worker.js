// The rules run here, off the page's main thread, so a heavy moment never stalls the picture.
import { SimCore } from './simcore.js';
let core = null;
onmessage = e => {
  const m = e.data; try {
    if (m.k === 'init') { core = new SimCore(m.cfg); if (m.cfg.load) core.run(m.cfg.load, v => postMessage({ k: 'prog', v })); const r = core.init(); postMessage({ k: 'init', id: m.id, r }, [r.snap.buf]); }
    else if (m.k === 'step' && core) { const t = performance.now(), r = core.step(m.cmds, m.buf); r.ms = performance.now() - t; postMessage({ k: 'step', id: m.id, r }, [r.buf]); }
  } catch (err) { postMessage({ k: 'err', id: m.id, msg: String(err && err.stack || err) }); }
};
