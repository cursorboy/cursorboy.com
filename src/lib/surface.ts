/**
 * The ground and everything standing on it, on the GPU. The ground is a skin of
 * water: a click sends real waves across it, which bend the light on the ground
 * and lift and shove the cursors. The waves are a formula, so the page can ask
 * for the same numbers (`height`).
 */
export type Wave = { x: number; y: number; t: number; a: number; v: number };
export const MAXW = 12;
const WIDE = 30, LIFE = 2.2;

const WAVES = `
uniform vec4 w[${MAXW}]; // x, y, age, strength
uniform float wv[${MAXW}]; // how fast it goes; fast ones are over sooner
uniform int wn;
// height, and its slope
vec3 water(vec2 p) {
  vec3 o = vec3(0.0);
  for (int i = 0; i < wn; i++) {
    vec2 v = p - w[i].xy;
    float d = length(v) + 0.001, t = w[i].z;
    vec2 u = v / d;
    // one ring, and that's all
    float q = wv[i] * t - d - 30.0;
    float env = exp(-q * q / ${(2 * WIDE * WIDE).toFixed(1)}) * exp(-t * wv[i] / 380.0) / (1.0 + d / 600.0) * w[i].w;
    o.x += env;
    o.yz += u * env * q / ${(WIDE * WIDE).toFixed(1)};
    // the dent it makes, filling in
    float c = exp(-d * d / 2000.0) * exp(-t * 9.0) * 1.1 * w[i].w;
    o.x -= c;
    o.yz += u * c * d / 1000.0;
  }
  return o;
}`;

const compile = (gl: WebGL2RenderingContext, vs: string, fs: string) => {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, `#version 300 es\nprecision highp float;\n${src}`);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
  return p;
};

/**
 * Per cursor: x, y, size, angle, r, g, b, then for the ones standing on a solid:
 * height off the page, how the surface falls away across and down, and how much
 * it turns with the solid (below zero: it is on the back).
 * Last, how far it has rolled over: 1 is face up, 0 is edge on.
 */
export const STRIDE = 12;
export type View = { cx: number; cy: number; yaw: number; pitch: number };

export class Surface {
  private gl: WebGL2RenderingContext;
  private ground: WebGLProgram;
  private flock: WebGLProgram;
  private buf: WebGLBuffer;
  private vaoF: WebGLVertexArrayObject;
  private vao0: WebGLVertexArrayObject;
  private cap = 0;
  private locs = new Map<WebGLProgram, Record<string, WebGLUniformLocation | null>>();
  waves: Wave[] = [];

  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("no webgl2");
    this.gl = gl;
    this.ground = compile(gl, `
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`, `
uniform vec2 size; uniform float dpr; uniform vec3 base; out vec4 o;
${WAVES}
void main() {
  vec2 p = vec2(gl_FragCoord.x / dpr, size.y - gl_FragCoord.y / dpr);
  if (wn == 0) { o = vec4(base, 1.0); return; }
  vec3 h = water(p);
  vec3 n = normalize(vec3(-h.yz * 2.1, 1.0));
  vec3 L = normalize(vec3(-0.55, -0.75, 0.62));
  float lit = dot(n, L) - L.z;
  float glint = pow(max(0.0, dot(reflect(-L, n), vec3(0.0, 0.0, 1.0))), 22.0);
  float rest = pow(max(0.0, L.z), 22.0);
  // deep in the troughs, pale on the crests
  vec3 c = base * (1.0 + lit * 0.62) + vec3(1.0) * (glint - rest) * 0.5 + vec3(0.02, 0.025, 0.03) * h.x * 0.06;
  o = vec4(clamp(c, 0.0, 1.0), 1.0);
}`);
    this.flock = compile(gl, `
layout(location = 0) in vec4 a; layout(location = 1) in vec4 col; layout(location = 2) in vec4 on;
uniform vec2 size; uniform vec4 view; out vec3 c;
${WAVES}
void main() {
  vec2 P[6] = vec2[6](vec2(6.0, 0.0), vec2(-4.6, 4.2), vec2(-1.7, 0.0), vec2(6.0, 0.0), vec2(-1.7, 0.0), vec2(-4.6, -4.2));
  vec2 at = a.xy;
  float z = a.z, ang = a.w;
  vec3 k = col.rgb;
  if (wn > 0) {
    vec3 h = water(at);
    at -= h.yz * 13.0;
    at.y -= h.x * 2.2;
    z *= clamp(1.0 + h.x * 0.07, 0.45, 1.7);
    ang += (h.y - h.z) * 0.9;
    k *= clamp(1.0 + dot(h.yz, vec2(0.5, 0.7)) * 0.5, 0.6, 1.45);
  }
  vec2 v = P[gl_VertexID] * z;
  v.y *= on.w;
  k *= 1.0 + 0.5 * (1.0 - abs(on.w));
  float cs = cos(ang), sn = sin(ang), w3 = abs(on.z);
  v = vec2(v.x * cs - v.y * sn, v.x * sn + v.y * cs);
  // lie on the surface, then turn with it
  vec3 d = vec3(v, dot(on.xy, v));
  float cy = cos(view.z), sy = sin(view.z), cp = cos(view.w), sp = sin(view.w);
  mat3 R = mat3(cy, sy * sp, -sy * cp, 0.0, cp, sp, sy, -cy * sp, cy * cp);
  if (w3 > 0.01) {
    vec3 nrm = normalize(vec3(-on.xy, 1.0)) * sign(on.z), L = normalize(vec3(-0.45, -0.65, 0.7));
    k *= 1.0 + w3 * (0.45 * (dot(R * nrm, L) - dot(nrm, L)) + 0.16 * (dot(nrm, L) - L.z));
    d = mix(vec3(v, 0.0), R * d, w3);
  } else d = vec3(v, 0.0);
  vec3 q = vec3(at, col.w) + d;
  q.xy = view.xy + (q.xy - view.xy) * 1500.0 / max(500.0, 1500.0 - q.z);
  gl_Position = vec4(q.x / size.x * 2.0 - 1.0, 1.0 - q.y / size.y * 2.0, clamp(-q.z / 4000.0, -0.99, 0.99), 1.0);
  // folded down the middle, like a paper dart
  c = k * mix(1.0, gl_VertexID < 3 ? 1.09 : 0.88, smoothstep(0.28, 0.9, z));
}`, `in vec3 c; out vec4 o; void main() { o = vec4(c, 1.0); }`);
    this.buf = gl.createBuffer()!;
    this.vao0 = gl.createVertexArray()!;
    this.vaoF = gl.createVertexArray()!;
    gl.bindVertexArray(this.vaoF);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    for (const [loc, n, off] of [[0, 4, 0], [1, 4, 16], [2, 4, 32]]) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, n, gl.FLOAT, false, STRIDE * 4, off);
      gl.vertexAttribDivisor(loc, 1);
    }
  }
  private u(p: WebGLProgram, name: string) {
    let m = this.locs.get(p);
    if (!m) this.locs.set(p, (m = {}));
    return (m[name] ??= this.gl.getUniformLocation(p, name));
  }
  poke(x: number, y: number, a = 9, v = 470) {
    this.waves.push({ x, y, t: performance.now() / 1000, a, v });
    if (this.waves.length > MAXW) this.waves.shift();
  }
  /** Drop waves that have died away. */
  tidy(now: number) {
    this.waves = this.waves.filter((q) => now / 1000 - q.t < LIFE);
    return this.waves.length;
  }
  /** How the water leans at a point: the slope, as [x, y]. */
  slope(px: number, py: number, now: number, out: { x: number; y: number; px: number; py: number }) {
    out.x = out.y = out.px = out.py = 0;
    for (const q of this.waves) {
      const t = now / 1000 - q.t, dx = px - q.x, dy = py - q.y, d = Math.sqrt(dx * dx + dy * dy) + 0.001, b = q.v * t - d - 30;
      if (b < -90 || b > 90) continue;
      const e = Math.exp((-b * b) / (2 * WIDE * WIDE)) * Math.exp((-t * q.v) / 380) / (1 + d / 600) * q.a, g = (e * b) / (WIDE * WIDE);
      out.x += (dx / d) * g;
      out.y += (dy / d) * g;
      // what it carries along with it
      out.px += (dx / d) * e;
      out.py += (dy / d) * e;
    }
  }
  draw(vw: number, vh: number, dpr: number, base: number[], data: Float32Array, n: number, now: number, view: View) {
    const gl = this.gl;
    const live = this.tidy(now);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const W = new Float32Array(MAXW * 4), V = new Float32Array(MAXW);
    this.waves.forEach((q, i) => (W.set([q.x, q.y, now / 1000 - q.t, q.a], i * 4), (V[i] = q.v)));
    gl.disable(gl.BLEND);
    gl.useProgram(this.ground);
    gl.bindVertexArray(this.vao0);
    gl.uniform2f(this.u(this.ground, "size"), vw, vh);
    gl.uniform1f(this.u(this.ground, "dpr"), dpr);
    gl.uniform3f(this.u(this.ground, "base"), base[0], base[1], base[2]);
    gl.uniform1i(this.u(this.ground, "wn"), live);
    gl.uniform4fv(this.u(this.ground, "w"), W);
    gl.uniform1fv(this.u(this.ground, "wv"), V);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(this.flock);
    gl.bindVertexArray(this.vaoF);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    if (this.cap < data.length) {
      this.cap = data.length;
      gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * STRIDE);
    gl.uniform2f(this.u(this.flock, "size"), vw, vh);
    gl.uniform1i(this.u(this.flock, "wn"), live);
    gl.uniform4fv(this.u(this.flock, "w"), W);
    gl.uniform1fv(this.u(this.flock, "wv"), V);
    gl.uniform4f(this.u(this.flock, "view"), view.cx, view.cy, view.yaw, view.pitch);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
    gl.bindVertexArray(null);
  }
  free() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
