// Thin WebGL2 helpers: programs with shared chunks, targets, buffers.
export class GLX {
  constructor(gl) { this.gl = gl; this.ubo = gl.createBuffer(); this.cur = null; this.units = {}; const v = this.vao0 = gl.createVertexArray(); this.floatBlend = gl.getExtension('EXT_float_blend'); this.cbf = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear'); this.aniso = gl.getExtension('EXT_texture_filter_anisotropic'); }
  prog(name, vs, fs, defs = '') {
    const gl = this.gl, p = gl.createProgram(), head = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DArray;precision highp sampler2DArrayShadow;\n' + defs + '\n';
    const src = new Map(), sh = (t, q) => { const o = gl.createShader(t); src.set(o, q); gl.shaderSource(o, head + q); gl.compileShader(o); return o; }, chk = o => { if (gl.getShaderParameter(o, gl.COMPILE_STATUS)) return ''; const log = gl.getShaderInfoLog(o) || 'compile failed', ln = +(/0:(\d+)/.exec(log) || [])[1]; return log.slice(0, 700) + (ln ? '\n' + (head + src.get(o)).split('\n').slice(Math.max(0, ln - 2), ln + 1).join('\n').slice(0, 900) : ''); };
    const a = sh(gl.VERTEX_SHADER, vs), b = sh(gl.FRAGMENT_SHADER, fs); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); let u = null;
    // checked on first use, so the browser can compile all programs side by side
    const fin = () => { if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(name + ': ' + (chk(a) || chk(b) || gl.getProgramInfoLog(p))); u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const q = gl.getActiveUniform(p, i), nm = q.name.replace('[0]', ''), l = gl.getUniformLocation(p, q.name); if (l) u[nm] = l; } const bi = gl.getUniformBlockIndex(p, 'Globals'); if (bi !== gl.INVALID_INDEX && bi !== 4294967295) gl.uniformBlockBinding(p, bi, 0); gl.deleteShader(a); gl.deleteShader(b); };
    return { p, name, t: {}, get u() { if (!u) fin(); return u; } };
  }
  use(o) { o.u; if (this.cur !== o) { this.gl.useProgram(o.p); this.cur = o; } return o; }
  tex(o, name, unit, target, t) { const gl = this.gl, l = o.u[name]; if (!l) return; if (o.t[name] !== unit) { gl.uniform1i(l, unit); o.t[name] = unit; } gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); }
  texture(w, h, ifmt, fmt, type, { data = null, filter = 'LINEAR', wrap = 'CLAMP_TO_EDGE', mips = false } = {}) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl[ifmt], w, h); if (data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl[fmt], gl[type], data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl[filter]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl[filter]);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl[wrap]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl[wrap]); if (mips && data) gl.generateMipmap(gl.TEXTURE_2D); t.w = w; t.h = h; return t;
  }
  target(w, h, ifmt = 'RGBA16F', { depth = null, filter = 'LINEAR', wrap } = {}) {
    const gl = this.gl, F = { RGBA16F: ['RGBA', 'HALF_FLOAT'], R11F_G11F_B10F: ['RGB', 'HALF_FLOAT'], RGBA8: ['RGBA', 'UNSIGNED_BYTE'], R8: ['RED', 'UNSIGNED_BYTE'], RGBA32F: ['RGBA', 'FLOAT'], R16F: ['RED', 'HALF_FLOAT'] }[ifmt];
    const tex = this.texture(w, h, ifmt, F[0], F[1], { filter, wrap }), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); let dt = null;
    if (depth) { dt = this.texture(w, h, 'DEPTH_COMPONENT24', 'DEPTH_COMPONENT', 'UNSIGNED_INT', { filter: 'NEAREST' }); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dt, 0); }
    return { fb, tex, depth: dt, w, h, free: () => { gl.deleteFramebuffer(fb); gl.deleteTexture(tex); if (dt) gl.deleteTexture(dt); } };
  }
  msaa(w, h, samples) {
    const gl = this.gl, fb = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
    gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; return { fb, w, h, ok, free: () => { gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); } };
  }
  bind(t) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); if (t) gl.viewport(0, 0, t.w, t.h); else gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); }
  fs() { this.gl.bindVertexArray(this.vao0); this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }
  buffer(data, usage = 'STATIC_DRAW', target = 'ARRAY_BUFFER') { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl[target], b); gl.bufferData(gl[target], data, gl[usage]); return b; }
}
export const FSVS = 'out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}';
