import type { Frame, Sky } from './stage'

export const MAX_WAVES = 3
/** Texture px per CSS px for the light, which is soft; only the element's edge is drawn at full resolution */
const FINE = 1.5

export const VERTEX_FULL = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`

/** What every engine shares: the sky's uniforms, smooth noise and the running wave of a ripple */
export const SKY = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uSize;
uniform vec4 uBox;     // centre and half size of the element, px from the top left
uniform float uRadius, uSpan, uReach, uK, uSeed, uFrom, uOpen, uLight, uLift, uSurge, uFlow;
uniform vec3 uWave[${MAX_WAVES}];  // place, distance travelled, strength
float hash(float n) { return fract(sin(mod(n, 971.) * 12.9898 + 4.137) * 43758.5453); }
float noise(float x) { float i = floor(x), f = x - i; return mix(hash(i), hash(i + 1.), f * f * (3. - 2. * f)); }
// Noise that changes in place over time as well as drifting
float shift(float x, float t) { float i = floor(t), f = t - i; return mix(noise(x + i * 17.3), noise(x + (i + 1.) * 17.3), f * f * (3. - 2. * f)); }
float wave(float x) {
  float sum = 0.;
  for (int i = 0; i < ${MAX_WAVES}; i++) {
    float d = (abs(x - uWave[i].x) - uWave[i].y) / (uSpan * .13 + 7.);
    // A steep front with a long tail
    sum += uWave[i].z * exp(-d * d * (d > 0. ? 1.6 : .3));
  }
  return sum;
}
`

const SHOW = `#version 300 es
precision highp float;
uniform sampler2D uAir;
uniform vec2 uSize;
uniform vec4 uBox, uView, uFade;
uniform float uRadius, uDpr, uDark, uPower;
uniform vec3 uInk[4];
out vec4 o;

float box(vec2 p) {
  vec2 q = abs(p - uBox.xy) - uBox.zw + uRadius;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRadius;
}
vec4 air(vec2 p, float lod) { return textureLod(uAir, vec2(p.x, uSize.y - p.y) / uSize, lod); }
// Mip levels alone show their blocks; a ring of taps smooths them out
vec4 haze(vec2 p, float r, float lod) {
  vec4 sum = air(p, lod) * .25;
  for (int i = 0; i < 6; i++) {
    float a = float(i) * 1.0472 + .4;
    sum += air(p + vec2(cos(a), sin(a)) * r, lod) * .125;
  }
  return sum;
}
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  float d = box(p);
  vec4 e = vec4(0.);
  float outside = clamp(d * uDpr + .5, 0., 1.);
  if (outside > 0.) e = (air(p, 0.) + .3 * haze(p, 9., 3.) + .24 * haze(p, 26., 4.4)) * outside;
  if (outside < 1.) {
    // The light above mirrored in the edge: a bright hairline and a breath of colour below it
    float slope = box(p + vec2(0., .5)) - box(p - vec2(0., .5));
    float deep = max(0., -d), below = p.y - uBox.y + uBox.w;
    vec4 above = haze(vec2(p.x, p.y - below * 2.6 - 10.), 8., 2.8);
    float side = smoothstep(0., uRadius + 8., uBox.z - abs(p.x - uBox.x));
    e += above * (1.1 * exp(-deep * deep / .9) * smoothstep(-.2, -.95, slope) + .2 * side * exp(-below / (3. + uBox.w * .1))) * (1. - outside);
  }
  vec4 edge = smoothstep(vec4(0.), uFade, vec4(p - uView.xy, uView.zw - p));
  e *= uPower * edge.x * edge.y * edge.z * edge.w;
  // Without grain the faint outer light would end in visible steps
  float n = (grain(gl_FragCoord.xy) - .5) * .98 / 255.;
  if (uDark > .5) {
    vec3 c = 1. - exp(-(e.x * uInk[0] + e.y * uInk[1] + e.z * uInk[2] + e.w * uInk[3]) * 1.05);
    c = max(vec3(0.), c + n);
    o = vec4(c, max(c.r, max(c.g, c.b)));
  } else {
    // Each layer filters the white behind it like dyed silk; folds deepen up to a point, never to ink
    float all = e.x + e.y + e.z + e.w + 1e-4;
    e *= 1.7 * (1. - exp(-all * .85)) / all;
    vec3 t = exp(e.x * log(uInk[0]) + e.y * log(uInk[1]) + e.z * log(uInk[2]) + e.w * log(uInk[3]));
    vec3 taken = max(vec3(0.), 1. - t + n);
    float a = max(taken.r, max(taken.g, taken.b));
    o = vec4(a - taken, a);
  }
}`

export interface Program { id: WebGLProgram, at: Record<string, WebGLUniformLocation | null> }
export interface Target { gl: WebGL2RenderingContext, w: number, h: number, tw: number, th: number, texture: WebGLTexture, fbo: WebGLFramebuffer, free: () => void }

/** One WebGL context for every instance on the page; each copies its part onto its own 2D canvas */
export class View {
  readonly cv = document.createElement('canvas')
  readonly gl: WebGL2RenderingContext | null
  users = 0
  private floats = false
  private programs = new Map<string, Program | undefined>()
  private empty: WebGLVertexArrayObject | null = null

  constructor() {
    this.gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false })
    this.floats = !!this.gl && !!(this.gl.getExtension('EXT_color_buffer_float') || this.gl.getExtension('EXT_color_buffer_half_float'))
    this.cv.addEventListener('webglcontextlost', () => this.programs.clear())
  }

  /** Light needs more range than 8 bits hold, so without float targets it falls back too */
  get ok() {
    return !!this.gl && this.floats && !this.gl.isContextLost()
  }

  /** Compiles on first use */
  program(name: string, fragment: string, vertex = VERTEX_FULL): Program | undefined {
    if (this.programs.has(name)) return this.programs.get(name)
    const gl = this.gl!
    const id = gl.createProgram()!
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(id, shader)
    }
    gl.linkProgram(id)
    let made: Program | undefined
    if (gl.getProgramParameter(id, gl.LINK_STATUS)) {
      made = { id, at: {} }
      const n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) as number
      for (let i = 0; i < n; i++) {
        const uniform = gl.getActiveUniform(id, i)!.name.replace('[0]', '')
        made.at[uniform] = gl.getUniformLocation(id, uniform)
      }
    }
    this.programs.set(name, made)
    return made
  }

  target(w: number, h: number): Target {
    const gl = this.gl!
    const fine = Math.min(FINE, Math.sqrt(700_000 / (w * h)))
    const tw = Math.ceil(w * fine)
    const th = Math.ceil(h * fine)
    const texture = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, 6, gl.RGBA16F, tw, th)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const fbo = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    return {
      gl, w, h, tw, th, texture, fbo,
      free: () => {
        gl.deleteTexture(texture)
        gl.deleteFramebuffer(fbo)
      },
    }
  }

  /** Starts a frame of light, where everything drawn adds up */
  into(t: Target) {
    const gl = this.gl!
    this.empty ??= gl.createVertexArray()
    gl.bindVertexArray(this.empty)
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo)
    gl.viewport(0, 0, t.tw, t.th)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
  }

  /** Selects a program made with `SKY` and tells it about one sky */
  use(name: string, fragment: string, vertex: string | undefined, s: Sky, f: Frame) {
    const p = this.program(name, fragment, vertex)
    if (!p) return undefined
    const gl = this.gl!
    const { at } = p
    gl.useProgram(p.id)
    gl.uniform2f(at.uSize ?? null, f.w, f.h)
    gl.uniform4f(at.uBox ?? null, s.x + s.w / 2, s.y + s.h / 2, s.w / 2, s.h / 2)
    const values: Record<string, number> = { uRadius: s.r, uSpan: s.span, uReach: s.reach, uK: s.k, uSeed: s.seed, uFrom: s.from, uOpen: s.open, uLight: s.light, uLift: s.lift, uSurge: s.surge, uFlow: s.flow }
    for (const key in values) gl.uniform1f(at[key] ?? null, values[key]!)
    for (let i = 0; i < MAX_WAVES; i++) {
      const o = s.waves[i]
      const age = o ? Math.max(0, o.age) : 0
      waves.set(o && o.age > 0 ? [o.x, age * (s.span * 0.95 + 50), Math.min(1.4, o.power) * Math.min(1, age * 7) * Math.exp(-age * 1.15)] : [0, 0, 0], i * 3)
    }
    gl.uniform3fv(at.uWave ?? null, waves)
    return at
  }

  /** Turns the light into colour on the 2D canvas: glowing on dark, tinted veils on light */
  show(f: Frame, s: Sky, t: Target) {
    const gl = this.gl!
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.disable(gl.BLEND)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, t.texture)
    gl.generateMipmap(gl.TEXTURE_2D)
    const dpr = Math.min(f.dpr, 2, Math.sqrt(1_300_000 / (f.w * f.h)))
    const w = Math.ceil(f.w * dpr)
    const h = Math.ceil(f.h * dpr)
    // It only grows, so instances don't reallocate it in turn
    if (this.cv.width < w) this.cv.width = w
    if (this.cv.height < h) this.cv.height = h
    const p = this.program('show', SHOW)
    if (!p) return
    const { at } = p
    gl.viewport(0, 0, w, h)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.useProgram(p.id)
    gl.uniform1i(at.uAir ?? null, 0)
    gl.uniform2f(at.uSize ?? null, f.w, f.h)
    gl.uniform4f(at.uBox ?? null, s.x + s.w / 2, s.y + s.h / 2, s.w / 2, s.h / 2)
    gl.uniform1f(at.uRadius ?? null, s.r)
    gl.uniform1f(at.uDpr ?? null, dpr)
    gl.uniform1f(at.uDark ?? null, s.dark ? 1 : 0)
    gl.uniform1f(at.uPower ?? null, s.power)
    gl.uniform3fv(at.uInk ?? null, s.inks)
    gl.uniform4f(at.uView ?? null, ...f.view)
    gl.uniform4f(at.uFade ?? null, 26, 26, 26, 26)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    f.ctx.drawImage(this.cv, 0, this.cv.height - h, w, h, 0, 0, w / dpr, h / dpr)
  }

  leave() {
    this.users--
    if (!this.users) this.cv.width = this.cv.height = 1
  }
}

const waves = new Float32Array(MAX_WAVES * 3)
