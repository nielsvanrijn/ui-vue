import type { Frame, Rgb } from './host'

/** Up to this many elements stand in one flow as obstacles, and this many holes eat into a dissolving one */
export const MAX_SOLIDS = 3
export const HOLES = 9
const MAX_SPLATS = 96
const PRESSURE_STEPS = 22
const STRIDE = 7

const VERT = `#version 300 es
in vec2 corner;
out vec2 uv;
void main() {
  uv = corner * .5 + .5;
  gl_Position = vec4(corner, 0., 1.);
}`

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 color;
uniform vec2 size;
uniform float cell;
`

const SOLIDS = `
uniform vec4 boxes[${MAX_SOLIDS}];
uniform vec2 boxInfo[${MAX_SOLIDS}];
float box(vec2 p, vec4 b, float r) {
  vec2 q = abs(p - b.xy) - b.zw + r;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}
float solid(vec2 p) {
  float s = 0.;
  for (int i = 0; i < ${MAX_SOLIDS}; i++) if (boxInfo[i].y > 0.) s = max(s, boxInfo[i].y * step(box(p, boxes[i], boxInfo[i].x), -.35 * cell));
  return s;
}`

const NOISE = `
float hash(vec2 p) {
  p = fract(p * vec2(.1031, .1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float slope(vec2 i, vec2 f) {
  float a = hash(i) * 6.2832;
  return dot(vec2(cos(a), sin(a)), f);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.);
  return 1.5 * mix(mix(slope(i, f), slope(i + vec2(1, 0), f - vec2(1, 0)), u.x), mix(slope(i + vec2(0, 1), f - vec2(0, 1)), slope(i + 1., f - 1.), u.x), u.y);
}`

// Catmull-Rom sampling keeps thin filaments that bilinear sampling would smear out
const SHARP = `
vec4 sharp(sampler2D t, vec2 at, vec2 res) {
  vec2 p = at * res, c = floor(p - .5) + .5, f = p - c;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f);
  vec2 w12 = w1 + w2, a = (c - 1.) / res, b = (c + w2 / w12) / res, d = (c + 2.) / res;
  vec4 mid = texture(t, b);
  vec4 sum = mid * w12.x * w12.y
    + texture(t, vec2(b.x, a.y)) * w12.x * w0.y + texture(t, vec2(a.x, b.y)) * w0.x * w12.y
    + texture(t, vec2(d.x, b.y)) * w3.x * w12.y + texture(t, vec2(b.x, d.y)) * w12.x * w3.y;
  return sum / (w12.x * w12.y + w12.x * w0.y + w0.x * w12.y + w3.x * w12.y + w12.x * w3.y);
}`

const CURL = `${HEAD}
uniform sampler2D vel;
void main() {
  vec2 e = 1. / size;
  color = vec4((texture(vel, uv + vec2(e.x, 0)).y - texture(vel, uv - vec2(e.x, 0)).y - texture(vel, uv + vec2(0, e.y)).x + texture(vel, uv - vec2(0, e.y)).x) * .5);
}`

const MOVE = `${HEAD}${SOLIDS}${NOISE}
uniform sampler2D vel, curl, dye;
uniform float dt, time, rise, swirl, turbulence, damp, scale;
void main() {
  vec2 e = 1. / size, p = uv * size * cell;
  if (solid(p) > .5) { color = vec4(0); return; }
  vec2 v = texture(vel, uv - texture(vel, uv).xy * dt * e / cell).xy;
  float ink = min(texture(dye, uv).r, 1.5);
  float l = abs(texture(curl, uv - vec2(e.x, 0)).r), r = abs(texture(curl, uv + vec2(e.x, 0)).r);
  float t = abs(texture(curl, uv - vec2(0, e.y)).r), b = abs(texture(curl, uv + vec2(0, e.y)).r);
  vec2 g = vec2(r - l, b - t);
  g /= length(g) + .01;
  v += vec2(g.y, -g.x) * texture(curl, uv).r * swirl * dt;
  // Curl noise only stirs where there is ink, so the rest of the water stays still
  vec2 q = p * scale + vec2(0, time * .35), h = vec2(.35, 0);
  vec2 c = vec2(noise(q + h.yx) - noise(q - h.yx), noise(q - h) - noise(q + h));
  q = p * scale * 2.6 - vec2(time * .5, 0);
  c += .4 * vec2(noise(q + h.yx) - noise(q - h.yx), noise(q - h) - noise(q + h));
  v += (c * turbulence - vec2(0, rise)) * min(ink * 3., 1.) * dt;
  color = vec4(v * exp(-damp * dt), 0, 1);
}`

const DIVERGENCE = `${HEAD}${SOLIDS}
uniform sampler2D vel;
uniform vec4 source;
void main() {
  vec2 e = 1. / size, p = uv * size * cell;
  float d = (texture(vel, uv + vec2(e.x, 0)).x - texture(vel, uv - vec2(e.x, 0)).x + texture(vel, uv + vec2(0, e.y)).y - texture(vel, uv - vec2(0, e.y)).y) * .5;
  vec2 o = (p - source.xy) / max(source.z, 1.);
  color = vec4(d - source.w * exp(-dot(o, o)));
}`

const PRESSURE = `${HEAD}${SOLIDS}
uniform sampler2D pressure, divergence;
uniform float keep;
void main() {
  vec2 e = 1. / size, p = uv * size * cell;
  float c = texture(pressure, uv).r;
  float l = mix(texture(pressure, uv - vec2(e.x, 0)).r, c, solid(p - vec2(cell, 0)));
  float r = mix(texture(pressure, uv + vec2(e.x, 0)).r, c, solid(p + vec2(cell, 0)));
  float t = mix(texture(pressure, uv - vec2(0, e.y)).r, c, solid(p - vec2(0, cell)));
  float b = mix(texture(pressure, uv + vec2(0, e.y)).r, c, solid(p + vec2(0, cell)));
  color = vec4(((l + r + t + b) * keep - texture(divergence, uv).r) * .25);
}`

const PROJECT = `${HEAD}${SOLIDS}
uniform sampler2D vel, pressure;
void main() {
  vec2 e = 1. / size, p = uv * size * cell;
  if (solid(p) > .5) { color = vec4(0); return; }
  float c = texture(pressure, uv).r;
  float l = mix(texture(pressure, uv - vec2(e.x, 0)).r, c, solid(p - vec2(cell, 0)));
  float r = mix(texture(pressure, uv + vec2(e.x, 0)).r, c, solid(p + vec2(cell, 0)));
  float t = mix(texture(pressure, uv - vec2(0, e.y)).r, c, solid(p - vec2(0, cell)));
  float b = mix(texture(pressure, uv + vec2(0, e.y)).r, c, solid(p + vec2(0, cell)));
  color = vec4(texture(vel, uv).xy - vec2(r - l, b - t) * .5, 0, 1);
}`

const CARRY = `${HEAD}${SOLIDS}${SHARP}
uniform sampler2D vel, dye;
uniform float dt, fade, thin;
uniform vec4 source;
void main() {
  vec2 px = size * cell, p = uv * px;
  vec2 at = uv - texture(vel, uv).xy * dt / px, e = 1. / size;
  float d = sharp(dye, at, size).r;
  float top = max(max(texture(dye, at + e * .5).r, texture(dye, at - e * .5).r), max(texture(dye, at + vec2(e.x, -e.y) * .5).r, texture(dye, at + vec2(-e.x, e.y) * .5).r));
  d = clamp(d, 0., top * 1.02);
  d = max(0., d * exp(-fade * dt) - thin * dt);
  // Water welling up from the source thins the ink it pushes away
  vec2 w = (p - source.xy) / source.z;
  if (source.w > 0.) d *= exp(-source.w * exp(-dot(w, w)) * dt);
  vec2 rim = min(p, px - p);
  d *= 1. - (1. - smoothstep(0., 26., min(rim.x, rim.y))) * min(1., dt * 9.);
  if (solid(p) > .5) d *= exp(-dt * 7.);
  color = vec4(min(d, 3.), 0, 0, 1);
}`

// What the mask takes from an element this frame turns into smoke right there
const RELEASE = `${HEAD}${NOISE}
uniform vec4 veil, look;
uniform vec3 holes[${HOLES}];
uniform float soft, amount;
float left(vec2 p, float grow) {
  float a = 1.;
  for (int i = 0; i < ${HOLES}; i++) a *= clamp((distance(p, holes[i].xy) - grow * holes[i].z) / soft + 1., 0., 1.);
  return a;
}
void main() {
  vec2 p = uv * size * cell;
  vec2 q = abs(p - veil.xy) - veil.zw + look.z;
  float inside = clamp(.5 - (length(max(q, 0.)) + min(max(q.x, q.y), 0.) - look.z), 0., 1.);
  float grain = .6 + .55 * noise(p * .022 + look.w) + .3 * noise(p.yx * .06);
  color = vec4(amount * inside * max(0., left(p, look.x) - left(p, look.y)) * max(grain, .1), 0, 0, 0);
}`

const SPLAT_VERT = `#version 300 es
in vec2 corner;
in vec4 spot;
in vec3 give;
uniform vec2 px;
out vec2 o;
flat out vec3 g;
void main() {
  o = corner * 2.4;
  g = give;
  gl_Position = vec4((spot.xy + o * spot.z) / px * 2. - 1., 0., 1.);
}`

const SPLAT = `#version 300 es
precision highp float;
in vec2 o;
flat in vec3 g;
uniform float carry;
out vec4 color;
void main() {
  float a = exp(-dot(o, o));
  color = carry > .5 ? vec4(g.xy * a, 0, 0) : vec4(g.z * a, 0, 0, 0);
}`

// Lit as a volume: thickness gives the slope, and a short march towards the light gives the shade
const SHOW = `${HEAD}${SHARP}
uniform sampler2D dye;
uniform vec3 deep, base, lit;
uniform float body, gloss, spanX, spanY;
uniform vec4 view, fades;
void main() {
  vec2 at = vec2(uv.x, 1. - uv.y) * vec2(spanX, spanY), px = 1. / (size * cell);
  float d = max(0., sharp(dye, at, size).r);
  if (d < .003) { color = vec4(0); return; }
  vec2 s = vec2(0);
  for (int i = 0; i < 3; i++) {
    float r = i == 0 ? 1.2 : i == 1 ? 3. : 7.;
    vec2 e = px * r;
    s += vec2(texture(dye, at + vec2(e.x, 0)).r - texture(dye, at - vec2(e.x, 0)).r, texture(dye, at + vec2(0, e.y)).r - texture(dye, at - vec2(0, e.y)).r) * (i == 0 ? .9 : i == 1 ? .8 : .55);
  }
  vec3 n = normalize(vec3(-s * 1.9, 1.));
  vec3 sun = normalize(vec3(-.5, -.72, .62));
  float shade = 0., far = 2.;
  for (int i = 0; i < 7; i++) {
    shade += texture(dye, at + sun.xy * far * px).r * (far * .055);
    far *= 1.5;
  }
  float light = exp(-shade * .75) * (.35 + .8 * max(0., dot(n, sun)));
  light += .16 * (1. - exp(-d * 2.));
  vec3 c = mix(deep, base, smoothstep(.05, .55, light));
  c = mix(c, lit, smoothstep(.5, 1.05, light) * gloss);
  // Fades before the canvas ends, so rising smoke never shows a straight edge
  vec2 q = at / px;
  vec4 rim = smoothstep(vec4(0), fades, vec4(q - view.xy, view.zw - q));
  color = vec4(c, 1) * (1. - exp(-d * body)) * min(min(rim.x, rim.y), min(rim.z, rim.w));
}`

interface Target { tex: WebGLTexture, fbo: WebGLFramebuffer, w: number, h: number }
interface Program { id: WebGLProgram, at: Map<string, WebGLUniformLocation | null> }

interface Studio {
  gl: WebGL2RenderingContext
  canvas: HTMLCanvasElement
  quad: WebGLVertexArrayObject
  splats: WebGLVertexArrayObject
  spots: WebGLBuffer
  programs: Record<'curl' | 'move' | 'divergence' | 'pressure' | 'project' | 'carry' | 'release' | 'splat' | 'show', Program>
}

// Browsers allow few WebGL contexts per page, so all elements share one
let studio: Studio | undefined
let refused = false
let users = 0

function openStudio(): Studio | undefined {
  if (studio && !studio.gl.isContextLost()) return studio
  if (refused) return undefined
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: true })
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) {
    refused = true
    return undefined
  }
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    return s
  }
  const program = (frag: string, vert = VERT): Program => {
    const id = gl.createProgram()!
    gl.attachShader(id, compile(gl.VERTEX_SHADER, vert))
    gl.attachShader(id, compile(gl.FRAGMENT_SHADER, frag))
    ;['corner', 'spot', 'give'].forEach((name, i) => gl.bindAttribLocation(id, i, name))
    gl.linkProgram(id)
    if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) refused = true
    return { id, at: new Map() }
  }
  const programs = {
    curl: program(CURL), move: program(MOVE), divergence: program(DIVERGENCE), pressure: program(PRESSURE),
    project: program(PROJECT), carry: program(CARRY), release: program(RELEASE), splat: program(SPLAT, SPLAT_VERT), show: program(SHOW),
  }
  if (refused) return undefined
  const corners = gl.createBuffer()!
  gl.bindBuffer(gl.ARRAY_BUFFER, corners)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const quad = gl.createVertexArray()!
  const splats = gl.createVertexArray()!
  for (const vao of [quad, splats]) {
    gl.bindVertexArray(vao)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  }
  const spots = gl.createBuffer()!
  gl.bindBuffer(gl.ARRAY_BUFFER, spots)
  gl.bufferData(gl.ARRAY_BUFFER, MAX_SPLATS * STRIDE * 4, gl.DYNAMIC_DRAW)
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, STRIDE * 4, 0)
  gl.vertexAttribDivisor(1, 1)
  gl.enableVertexAttribArray(2)
  gl.vertexAttribPointer(2, 3, gl.FLOAT, false, STRIDE * 4, 16)
  gl.vertexAttribDivisor(2, 1)
  gl.bindVertexArray(null)
  return studio = { gl, canvas, quad, splats, spots, programs }
}

/** The part of one dissolving element that turns into smoke this frame */
export interface Release {
  /** x, y, half width, half height */
  box: [number, number, number, number]
  /** Hole growth before and after this frame, corner radius, seed */
  look: [number, number, number, number]
  /** x, y, speed per hole */
  holes: Float32Array
  /** Width of the soft edge of a hole */
  soft: number
  amount: number
}

/** Compiles the shaders ahead of the first burst, which they would hold up */
export function warm() {
  openStudio()
}

/** One frame's worth of instructions for the flow */
export interface Stir {
  dt: number
  time: number
  /** Upward pull on the ink in px/s² */
  rise: number
  turbulence: number
  /** Noise cells per px */
  scale: number
  /** How much small curls are kept alive */
  curl: number
  /** Share of the ink lost per second, and a fixed amount that eats the thin edges */
  fade: number
  thin: number
  /** Expanding source: x, y, radius, strength */
  source: Float32Array
  /** x, y, half width, half height per element */
  boxes: Float32Array
  /** Radius and solidity (0 or 1) per element */
  boxInfo: Float32Array
  releases: Release[]
}

export interface Look {
  deep: Rgb
  base: Rgb
  lit: Rgb
  body: number
  gloss: number
  /** Px over which the ink fades at each side of the frame's view */
  fades: number[]
}

/** Something that carries ink: the fluid, or soft puffs where the GPU can't be used */
export interface Flow {
  readonly w: number
  readonly h: number
  readonly lost: boolean
  /** Queues ink and momentum for the next step */
  splat: (x: number, y: number, radius: number, vx: number, vy: number, ink: number) => void
  step: (o: Stir) => void
  show: (f: Frame, look: Look) => void
  free: () => void
}

/**
 * Incompressible flow on the GPU: ink is carried by a coarse velocity grid on a finer grid of its own.
 * Positions are canvas px with y down.
 */
export class Fluid implements Flow {
  private vel: [Target, Target]
  private dye: [Target, Target]
  private pressure: [Target, Target]
  private divergence: Target
  private curl: Target
  private spots = new Float32Array(MAX_SPLATS * STRIDE)
  private count = 0
  private readonly gw: number
  private readonly gh: number
  private readonly cell: number
  private readonly fine: number

  static open(w: number, h: number) {
    const s = openStudio()
    return s ? new Fluid(s, w, h) : undefined
  }

  private constructor(private s: Studio, readonly w: number, readonly h: number) {
    users++
    this.cell = Math.max(3, Math.sqrt(w * h / 26000))
    this.gw = Math.ceil(w / this.cell)
    this.gh = Math.ceil(h / this.cell)
    // Ink cells per px
    this.fine = Math.min(1.5, Math.sqrt(420000 / (w * h)))
    const { gl } = s
    const v = () => this.target(this.gw, this.gh, gl.RG16F, gl.RG)
    const one = () => this.target(this.gw, this.gh, gl.R16F, gl.RED)
    const d = () => this.target(Math.ceil(w * this.fine), Math.ceil(h * this.fine), gl.R16F, gl.RED)
    this.vel = [v(), v()]
    this.dye = [d(), d()]
    this.pressure = [one(), one()]
    this.divergence = one()
    this.curl = one()
  }

  get lost() {
    return this.s.gl.isContextLost()
  }

  private target(w: number, h: number, format: number, layout: number): Target {
    const { gl } = this.s
    const tex = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, format, w, h, 0, layout, gl.HALF_FLOAT, null)
    const fbo = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    return { tex, fbo, w, h }
  }

  /** Queues ink and momentum for the next step */
  splat(x: number, y: number, radius: number, vx: number, vy: number, ink: number) {
    if (this.count >= MAX_SPLATS) return
    const i = this.count++ * STRIDE
    const { spots } = this
    spots[i] = x
    spots[i + 1] = y
    spots[i + 2] = radius
    spots[i + 4] = vx
    spots[i + 5] = vy
    spots[i + 6] = ink
  }

  private loc(p: Program, name: string) {
    let at = p.at.get(name)
    if (at === undefined) p.at.set(name, at = this.s.gl.getUniformLocation(p.id, name))
    return at
  }

  private use(name: keyof Studio['programs'], inputs: [string, Target][] = []) {
    const { gl, programs } = this.s
    const p = programs[name]
    gl.useProgram(p.id)
    inputs.forEach(([key, t], i) => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, t.tex)
      gl.uniform1i(this.loc(p, key), i)
    })
    return p
  }

  private pass(p: Program, to: Target, cell = this.cell) {
    const { gl } = this.s
    gl.uniform2f(this.loc(p, 'size'), to.w, to.h)
    gl.uniform1f(this.loc(p, 'cell'), cell)
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo)
    gl.viewport(0, 0, to.w, to.h)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  private solids(p: Program, o: Stir) {
    const { gl } = this.s
    gl.uniform4fv(this.loc(p, 'boxes'), o.boxes)
    gl.uniform2fv(this.loc(p, 'boxInfo'), o.boxInfo)
  }

  step(o: Stir) {
    const { s, vel, dye, pressure, cell } = this
    const { gl } = s
    gl.disable(gl.BLEND)

    if (this.count) {
      const p = this.use('splat')
      gl.bindVertexArray(s.splats)
      gl.bindBuffer(gl.ARRAY_BUFFER, s.spots)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.spots, 0, this.count * STRIDE)
      gl.uniform2f(this.loc(p, 'px'), this.gw * cell, this.gh * cell)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      for (const [to, carry] of [[vel[0], 1], [dye[0], 0]] as const) {
        gl.uniform1f(this.loc(p, 'carry'), carry)
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo)
        gl.viewport(0, 0, to.w, to.h)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count)
      }
      gl.disable(gl.BLEND)
      this.count = 0
    }
    gl.bindVertexArray(s.quad)

    this.pass(this.use('curl', [['vel', vel[0]]]), this.curl)

    let p = this.use('move', [['vel', vel[0]], ['curl', this.curl], ['dye', dye[0]]])
    this.solids(p, o)
    gl.uniform1f(this.loc(p, 'dt'), o.dt)
    gl.uniform1f(this.loc(p, 'time'), o.time)
    gl.uniform1f(this.loc(p, 'rise'), o.rise)
    gl.uniform1f(this.loc(p, 'swirl'), o.curl)
    gl.uniform1f(this.loc(p, 'turbulence'), o.turbulence)
    gl.uniform1f(this.loc(p, 'scale'), o.scale)
    gl.uniform1f(this.loc(p, 'damp'), 0.9)
    this.pass(p, vel[1])
    vel.reverse()

    p = this.use('divergence', [['vel', vel[0]]])
    gl.uniform4fv(this.loc(p, 'source'), o.source)
    this.pass(p, this.divergence)

    p = this.use('pressure')
    this.solids(p, o)
    for (let i = 0; i < PRESSURE_STEPS; i++) {
      p = this.use('pressure', [['pressure', pressure[0]], ['divergence', this.divergence]])
      gl.uniform1f(this.loc(p, 'keep'), i ? 1 : 0.8)
      this.pass(p, pressure[1])
      pressure.reverse()
    }

    p = this.use('project', [['vel', vel[0]], ['pressure', pressure[0]]])
    this.solids(p, o)
    this.pass(p, vel[1])
    vel.reverse()

    p = this.use('carry', [['vel', vel[0]], ['dye', dye[0]]])
    this.solids(p, o)
    gl.uniform1f(this.loc(p, 'dt'), o.dt)
    gl.uniform1f(this.loc(p, 'fade'), o.fade)
    gl.uniform1f(this.loc(p, 'thin'), o.thin)
    // Strength per second instead of per velocity cell
    gl.uniform4f(this.loc(p, 'source'), o.source[0]!, o.source[1]!, o.source[2]! || 1, o.source[3]! / cell)
    const grain = this.gw * cell / dye[1].w
    this.pass(p, dye[1], grain)
    if (o.releases.length) {
      p = this.use('release')
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.enable(gl.SCISSOR_TEST)
      for (const { box, look, holes, soft, amount } of o.releases) {
        const [x, y, w, h] = box
        gl.scissor(Math.floor((x - w) / grain) - 1, Math.floor((y - h) / grain) - 1, Math.ceil(2 * w / grain) + 3, Math.ceil(2 * h / grain) + 3)
        gl.uniform4fv(this.loc(p, 'veil'), box)
        gl.uniform4fv(this.loc(p, 'look'), look)
        gl.uniform3fv(this.loc(p, 'holes'), holes)
        gl.uniform1f(this.loc(p, 'soft'), soft)
        gl.uniform1f(this.loc(p, 'amount'), amount)
        this.pass(p, dye[1], grain)
      }
      gl.disable(gl.SCISSOR_TEST)
      gl.disable(gl.BLEND)
    }
    dye.reverse()
  }

  /** Lights the ink and draws it on a 2D canvas covering the same area */
  show({ ctx, dpr, view }: Frame, look: Look) {
    const { gl, canvas, quad } = this.s
    const k = Math.min(dpr, 2, Math.sqrt(1600000 / (this.w * this.h)))
    const w = Math.ceil(this.w * k)
    const h = Math.ceil(this.h * k)
    // The shared canvas only grows, as resizing it every frame would be slow
    if (canvas.width < w || canvas.height < h) {
      canvas.width = Math.max(canvas.width, w)
      canvas.height = Math.max(canvas.height, h)
    }
    const p = this.use('show', [['dye', this.dye[0]]])
    const c3 = (name: string, c: Rgb) => gl.uniform3f(this.loc(p, name), c.r / 255, c.g / 255, c.b / 255)
    c3('deep', look.deep)
    c3('base', look.base)
    c3('lit', look.lit)
    gl.uniform1f(this.loc(p, 'body'), look.body)
    gl.uniform1f(this.loc(p, 'gloss'), look.gloss)
    gl.uniform4fv(this.loc(p, 'view'), view)
    gl.uniform4fv(this.loc(p, 'fades'), look.fades)
    // The grid is rounded up to whole cells, so it reaches a little past the canvas
    gl.uniform1f(this.loc(p, 'spanX'), this.w / (this.gw * this.cell))
    gl.uniform1f(this.loc(p, 'spanY'), this.h / (this.gh * this.cell))
    gl.uniform2f(this.loc(p, 'size'), this.dye[0].w, this.dye[0].h)
    gl.uniform1f(this.loc(p, 'cell'), this.gw * this.cell / this.dye[0].w)
    gl.bindVertexArray(quad)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    // Another element's last frame may still lie next to this one and would bleed in at the edge
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.viewport(0, canvas.height - h, w, h)
    gl.disable(gl.BLEND)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    ctx.drawImage(canvas, 0, 0, w, h, 0, 0, this.w, this.h)
  }

  free() {
    const { gl, canvas } = this.s
    for (const t of [...this.vel, ...this.dye, ...this.pressure, this.divergence, this.curl]) {
      gl.deleteTexture(t.tex)
      gl.deleteFramebuffer(t.fbo)
    }
    users--
    if (!users) canvas.width = canvas.height = 1
  }
}
