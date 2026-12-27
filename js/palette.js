// Colours and surface settings per faction. 20 material slots: base colour + surface texture layer,
// then metalness, roughness, glow, texture scale.
const hex = h => { const n = parseInt(h.slice(1), 16), f = v => Math.pow(v / 255, 2.2); return [f(n >> 16), f(n >> 8 & 255), f(n & 255)]; };
export { hex };
// slot: default [layer, metal, rough, glow, freq]
const BASE = { PRIMARY: [8, .35, .42, 0, 2.2], SECOND: [8, .3, .45, 0, 2.2], TRIM: [8, .95, .3, 0, 3], STEEL: [8, .95, .34, 0, 2.6], DARK: [8, .85, .5, 0, 3], CLOTH: [9, 0, .88, 0, 2.2], CLOTH2: [9, 0, .88, 0, 2.6], LEATHER: [11, 0, .62, 0, 3.4], SKIN: [15, 0, .55, 0, 5], GLOW: [8, 0, .4, 9, 1], GLOW2: [8, 0, .4, 7, 1], RUBBER: [11, 0, .7, 0, 4], TRACK: [8, .7, .6, 0, 2], WOOD: [12, 0, .75, 0, 1.6], BONE: [10, 0, .5, 0, 2.4], FUR: [1, 0, .95, 0, 3.5], GLASS: [14, .1, .12, 0, 1.2], STONE: [10, 0, .85, 0, .8], FLESH: [15, 0, .42, 0, 2], ACCENT: [8, .2, .5, 0, 2.2] };
const DEF = { PRIMARY: '#8a8f96', SECOND: '#3a4656', TRIM: '#c9a35a', STEEL: '#b4b8bd', DARK: '#4a4c50', CLOTH: '#7a1f22', CLOTH2: '#2a3350', LEATHER: '#4a3222', SKIN: '#b98a6a', GLOW: '#7fd0ff', GLOW2: '#ffb050', RUBBER: '#17181a', TRACK: '#3b3a38', WOOD: '#6b4a2e', BONE: '#d9cdb2', FUR: '#7a6a56', GLASS: '#8fd8e8', STONE: '#7c7b76', FLESH: '#8a4a4a', ACCENT: '#c8501e' };
const ORDER = ['PRIMARY', 'SECOND', 'TRIM', 'STEEL', 'DARK', 'CLOTH', 'CLOTH2', 'LEATHER', 'SKIN', 'GLOW', 'GLOW2', 'RUBBER', 'TRACK', 'WOOD', 'BONE', 'FUR', 'GLASS', 'STONE', 'FLESH', 'ACCENT'];
// p: {SLOT:'#hex' | ['#hex', {l,m,r,e,f}]}
export function paletteRow(p) { const d = new Float32Array(160); ORDER.forEach((n, i) => { const b = [...BASE[n]]; let c = p[n] ?? DEF[n]; if (Array.isArray(c)) { const o = c[1]; if (o.l !== undefined) b[0] = o.l; if (o.m !== undefined) b[1] = o.m; if (o.r !== undefined) b[2] = o.r; if (o.e !== undefined) b[3] = o.e; if (o.f !== undefined) b[4] = o.f; c = c[0]; } const h = hex(c); d.set([h[0], h[1], h[2], b[0], b[1], b[2], b[3], b[4]], i * 8); }); return d; }
export const cssOf = (p, n) => { const c = p[n] ?? DEF[n]; return Array.isArray(c) ? c[0] : c; };
