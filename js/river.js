// The river: every orbit is one row, stacked top to bottom, dark where the star went dark.
// The whole light curve sits in a texture, so any period can be drawn at once, every frame.
const VS = `#version 300 es
in vec2 p; out vec2 v; void main(){ v = p*.5+.5; gl_Position = vec4(p,0,1); }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 v; out vec4 o;
uniform sampler2D L; uniform float P,T,t0,cad,n,rows,first,gain,span,seed,fade; uniform vec3 plate,ink; uniform vec2 px;
float at(float t){ float i = floor((t-t0)/cad+.5); if(i<0.||i>=n) return -99.; return texelFetch(L, ivec2(int(mod(i,2048.)), int(i/2048.)), 0).r; }
float h(vec2 q){ return fract(sin(dot(q,vec2(12.9898,78.233))+seed)*43758.5453); }
void main(){
  float y = (1.-v.y)*rows, r = floor(y), x = (v.x-.5)*span;
  float d = at(T + (first+r+x)*P);
  vec3 c = plate; float g = h(floor(v*px)) - .5;
  if (d > -50.) c = mix(plate, ink, clamp(.055 + d*gain + g*.02, 0., 1.) * fade); else c = mix(plate, ink, .012*fade);
  o = vec4(c,1);
}`;
export class River {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true }); this.c = canvas; if (!gl) return;
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const p = this.p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    this.u = new Proxy({}, { get: (o, k) => o[k] ??= gl.getUniformLocation(p, k) });
  }
  /** t in days, x = darkness in units of the typical noise */
  set(t, x, cad = 0.0204335) {
    const gl = this.gl; this.t = t; this.x = x; this.cad = cad; this.t0 = t[0]; const n = this.n = Math.round((t[t.length - 1] - t[0]) / cad) + 1, H = Math.ceil(n / 2048), d = new Float32Array(2048 * H).fill(-99);
    for (let i = 0; i < t.length; i++) d[Math.round((t[i] - t[0]) / cad)] = x[i];
    this.mid = (t[0] + t[t.length - 1]) / 2; if (!gl) return;
    gl.bindTexture(gl.TEXTURE_2D, this.tex ||= gl.createTexture()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 2048, H, 0, gl.RED, gl.FLOAT, d);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  }
  draw(P, T, { gain = 0.13, plate = [0.906, 0.902, 0.863], ink = [0.07, 0.085, 0.1], span = 1, fade = 1 } = {}) {
    const gl = this.gl, c = this.c; if (!gl || !this.t) return; const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr); if (!w) return;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } gl.viewport(0, 0, w, h);
    const total = this.t[this.t.length - 1] - this.t[0], first = Math.ceil((this.t[0] - T) / P - 0.5), rows = Math.max(1, Math.floor(total / P + 1)), u = this.u;
    gl.uniform1f(u.P, P); gl.uniform1f(u.T, T); gl.uniform1f(u.t0, this.t0); gl.uniform1f(u.cad, this.cad); gl.uniform1f(u.n, this.n); gl.uniform1f(u.rows, rows); gl.uniform1f(u.first, first);
    gl.uniform1f(u.gain, gain); gl.uniform1f(u.span, span); gl.uniform1f(u.seed, 1.7); gl.uniform1f(u.fade, fade); gl.uniform3fv(u.plate, plate); gl.uniform3fv(u.ink, ink); gl.uniform2f(u.px, w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** Average of every column: the same data, folded flat. */
  profile(P, T, bins = 160, span = 1) {
    const s = new Float32Array(bins), n = new Float32Array(bins), { t, x } = this;
    for (let i = 0; i < t.length; i++) { let q = (t[i] - T) / P; q -= Math.round(q); q /= span; if (q < -0.5 || q >= 0.5) continue; const b = Math.floor((q + 0.5) * bins); s[b] += Math.max(-4, Math.min(12, x[i])); n[b]++; }
    for (let b = 0; b < bins; b++) s[b] = n[b] ? s[b] / n[b] : 0; return s;
  }
}
