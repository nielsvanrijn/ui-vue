import type { Frame, Rgb } from './host'
import { FULL_PACE, type Grade } from './support'

/** Up to this many elements stand in one flow as obstacles, and this many holes eat into a dissolving one */
export const MAX_SOLIDS = 3
export const HOLES = 9
const MAX_SPLATS = 96
const STRIDE = 7
/** Ink cells per side of a tile; only tiles with ink in or near them are computed and drawn */
const TILE = 16
/** Light cells per ink cell and side: the edge comes from the ink itself */
const LIT = 0.5

// Chebyshev weights: a few passes that leave the large swirls as uncorrected as many plain ones would. The curls depend on that
const REACH = 0.9322
const KEEP = 0.8
const WEIGHTS = [1]
for (let i = 1; i < FULL_PACE.solves; i++) WEIGHTS.push(1 / (1 - REACH ** 2 * WEIGHTS[i - 1]! / (i > 1 ? 4 : 2)))

const VERT = `#version 300 es
in vec2 corner;
out vec2 uv;
void main() {
  uv = corner * .5 + .5;
  gl_Position = vec4(corner, 0., 1.);
}`

// One quad per tile, folded away where there is no ink
const TILE_VERT = `#version 300 es
in vec2 corner;
uniform sampler2D busy;
uniform vec2 tile;
uniform vec4 place;
out vec2 uv;
void main() {
  int cols = textureSize(busy, 0).x;
  ivec2 at = ivec2(gl_InstanceID % cols, gl_InstanceID / cols);
  uv = min((vec2(at) + corner * .5 + .5) * tile, 1.);
  gl_Position = texelFetch(busy, at, 0).r > .5 ? vec4(uv * place.xy + place.zw, 0., 1.) : vec4(2., 2., 0., 1.);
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

// Bits: this cell, and its left, right, upper and lower neighbour
const BAKE = `${HEAD}${SOLIDS}
void main() {
  vec2 p = uv * size * cell;
  color = vec4((solid(p) + 2. * solid(p - vec2(cell, 0)) + 4. * solid(p + vec2(cell, 0)) + 8. * solid(p - vec2(0, cell)) + 16. * solid(p + vec2(0, cell))) / 255.);
}`

const WALLS = `
uniform sampler2D walls;
int wall() {
  return int(texelFetch(walls, ivec2(gl_FragCoord.xy), 0).r * 255. + .5);
}
// The pressure around a cell; a wall gives back the cell's own
vec4 around(sampler2D t, float c) {
  vec2 e = 1. / size;
  int w = wall();
  return vec4(
    (w & 2) > 0 ? c : texture(t, uv - vec2(e.x, 0)).r, (w & 4) > 0 ? c : texture(t, uv + vec2(e.x, 0)).r,
    (w & 8) > 0 ? c : texture(t, uv - vec2(0, e.y)).r, (w & 16) > 0 ? c : texture(t, uv + vec2(0, e.y)).r);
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

const MOVE = `${HEAD}${WALLS}${NOISE}
uniform sampler2D vel, dye;
uniform float dt, time, rise, swirl, turbulence, damp, scale;
vec2 near(float x, float y) {
  return texture(vel, uv + vec2(x, y) / size).xy;
}
float curl(vec2 l, vec2 r, vec2 t, vec2 b) {
  return (r.y - l.y - b.x + t.x) * .5;
}
void main() {
  vec2 e = 1. / size, p = uv * size * cell;
  if ((wall() & 1) > 0) { color = vec4(0); return; }
  vec2 m = near(0., 0.), v = texture(vel, uv - m * dt * e / cell).xy;
  float ink = min(texture(dye, uv).r, 1.5);
  vec2 l = near(-1., 0.), r = near(1., 0.), t = near(0., -1.), b = near(0., 1.);
  vec2 lt = near(-1., -1.), rt = near(1., -1.), lb = near(-1., 1.), rb = near(1., 1.);
  vec2 g = vec2(
    abs(curl(m, near(2., 0.), rt, rb)) - abs(curl(near(-2., 0.), m, lt, lb)),
    abs(curl(lb, rb, m, near(0., 2.))) - abs(curl(lt, rt, near(0., -2.), m)));
  g /= length(g) + .01;
  v += vec2(g.y, -g.x) * curl(l, r, t, b) * swirl * dt;
  // Curl noise only stirs where there is ink, so the rest of the water stays still
  if (ink > .001) {
    vec2 q = p * scale + vec2(0, time * .35), h = vec2(.35, 0);
    vec2 c = vec2(noise(q + h.yx) - noise(q - h.yx), noise(q - h) - noise(q + h));
    q = p * scale * 2.6 - vec2(time * .5, 0);
    c += .4 * vec2(noise(q + h.yx) - noise(q - h.yx), noise(q - h) - noise(q + h));
    v += (c * turbulence - vec2(0, rise)) * min(ink * 3., 1.) * dt;
  }
  color = vec4(v * exp(-damp * dt), 0, 1);
}`

const DIVERGENCE = `${HEAD}
uniform sampler2D vel;
uniform vec4 source;
void main() {
  vec2 e = 1. / size, p = uv * size * cell;
  float d = (texture(vel, uv + vec2(e.x, 0)).x - texture(vel, uv - vec2(e.x, 0)).x + texture(vel, uv + vec2(0, e.y)).y - texture(vel, uv - vec2(0, e.y)).y) * .5;
  vec2 o = (p - source.xy) / max(source.z, 1.);
  color = vec4(d - source.w * exp(-dot(o, o)));
}`

const PRESSURE = `${HEAD}${WALLS}
uniform sampler2D pressure, divergence;
uniform float keep, weight;
void main() {
  vec4 n = around(pressure, texture(pressure, uv).r);
  color = vec4(((n.x + n.y + n.z + n.w) * keep - texture(divergence, uv).r) * .25 * weight);
}`

const PROJECT = `${HEAD}${WALLS}
uniform sampler2D vel, pressure;
void main() {
  if ((wall() & 1) > 0) { color = vec4(0); return; }
  vec4 n = around(pressure, texture(pressure, uv).r);
  color = vec4(texture(vel, uv).xy - (n.yw - n.xz) * .5, 0, 1);
}`

// Tiles with any ink
const FILLED = `${HEAD}
uniform sampler2D dye;
void main() {
  float most = 0.;
  vec2 cells = vec2(textureSize(dye, 0));
  vec2 from = floor(gl_FragCoord.xy) * ${TILE}. + 1.;
  for (int i = 0; i < ${TILE * TILE / 4}; i++) most = max(most, texture(dye, (from + 2. * vec2(i % ${TILE / 2}, i / ${TILE / 2})) / cells).r);
  color = vec4(step(.0004, most));
}`

// Tiles the ink can be in after this step: those next to it, and those the flow carries it to
const NEAR = `${HEAD}
uniform sampler2D filled, vel;
uniform vec2 tile, reach;
void main() {
  vec2 at = floor(gl_FragCoord.xy);
  float any = 0.;
  for (int i = 0; i < 9; i++) {
    vec2 o = vec2(i % 3, i / 3), q = (at + o * .5) * tile;
    any += texture(filled, (at + o - .5) / size).r + texture(filled, (q - texture(vel, q).xy * reach) / tile / size).r;
  }
  color = vec4(step(.002, any));
}`

const CARRY = `${HEAD}${SOLIDS}${SHARP}
uniform sampler2D vel, dye;
uniform float dt, fade, thin;
uniform vec4 source;
void main() {
  vec2 px = size * cell, p = uv * px;
  vec2 at = uv - texture(vel, uv).xy * dt / px, e = 1. / size;
  float top = max(max(texture(dye, at + e * .5).r, texture(dye, at - e * .5).r), max(texture(dye, at + vec2(e.x, -e.y) * .5).r, texture(dye, at + vec2(-e.x, e.y) * .5).r));
  if (top < .00001) { color = vec4(0); return; }
  float d = clamp(sharp(dye, at, size).r, 0., top * 1.02);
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
void main() {
  vec2 p = uv * size * cell;
  // What is left before and after
  vec2 left = vec2(1);
  for (int i = 0; i < ${HOLES}; i++) left *= clamp((distance(p, holes[i].xy) - look.xy * holes[i].z) / soft + 1., 0., 1.);
  if (left.x <= left.y) { color = vec4(0); return; }
  vec2 q = abs(p - veil.xy) - veil.zw + look.z;
  float inside = clamp(.5 - (length(max(q, 0.)) + min(max(q.x, q.y), 0.) - look.z), 0., 1.);
  float grain = .6 + .55 * noise(p * .022 + look.w) + .3 * noise(p.yx * .06);
  color = vec4(amount * inside * (left.x - left.y) * max(grain, .1), 0, 0, 0);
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
const LIGHT = `${HEAD}
uniform sampler2D dye;
void main() {
  vec2 px = 1. / (size * cell), c = .75 / size;
  if (texture(dye, uv + c).r + texture(dye, uv - c).r + texture(dye, uv + vec2(c.x, -c.y)).r + texture(dye, uv + vec2(-c.x, c.y)).r < .001) { color = vec4(0); return; }
  vec2 s = vec2(0);
  for (int i = 0; i < 3; i++) {
    float r = i == 0 ? 1.2 : i == 1 ? 3. : 7.;
    vec2 e = px * r;
    s += vec2(texture(dye, uv + vec2(e.x, 0)).r - texture(dye, uv - vec2(e.x, 0)).r, texture(dye, uv + vec2(0, e.y)).r - texture(dye, uv - vec2(0, e.y)).r) * (i == 0 ? .9 : i == 1 ? .8 : .55);
  }
  vec3 n = normalize(vec3(-s * 1.9, 1.));
  vec3 sun = normalize(vec3(-.5, -.72, .62));
  float shade = 0., far = 2.;
  for (int i = 0; i < 7; i++) {
    shade += texture(dye, uv + sun.xy * far * px).r * (far * .055);
    far *= 1.5;
  }
  color = vec4(exp(-shade * .75) * (.35 + .8 * max(0., dot(n, sun))));
}`

const SHOW = `${HEAD}${SHARP}
uniform sampler2D dye, light, vel;
uniform vec3 deep, base, lit;
uniform float body, gloss, ahead;
uniform vec4 view, fades;
void main() {
  vec2 px = 1. / (size * cell), at = uv;
  // Between two steps the ink is drawn a little further along the flow
  if (ahead > 0.) at -= texture(vel, uv).xy * ahead * px;
  float d = max(0., sharp(dye, at, size).r);
  if (d < .003) { color = vec4(0); return; }
  float l = texture(light, at).r + .16 * (1. - exp(-d * 2.));
  vec3 c = mix(deep, base, smoothstep(.05, .55, l));
  c = mix(c, lit, smoothstep(.5, 1.05, l) * gloss);
  // Fades before the canvas ends, so rising smoke never shows a straight edge
  vec2 q = uv / px;
  vec4 rim = smoothstep(vec4(0), fades, vec4(q - view.xy, view.zw - q));
  color = vec4(c, 1) * (1. - exp(-d * body)) * min(min(rim.x, rim.y), min(rim.z, rim.w));
}`

interface Target { tex: WebGLTexture, fbo: WebGLFramebuffer, w: number, h: number }
interface Program { id: WebGLProgram, at: Map<string, WebGLUniformLocation | null> }

const SHADERS = {
  move: [MOVE], divergence: [DIVERGENCE], pressure: [PRESSURE], project: [PROJECT], bake: [BAKE],
  filled: [FILLED], near: [NEAR], carry: [CARRY, TILE_VERT], release: [RELEASE], splat: [SPLAT, SPLAT_VERT],
  light: [LIGHT, TILE_VERT], show: [SHOW, TILE_VERT],
} satisfies Record<string, [frag: string, vert?: string]>

interface Studio {
  gl: WebGL2RenderingContext
  canvas: HTMLCanvasElement
  quad: WebGLVertexArrayObject
  splats: WebGLVertexArrayObject
  spots: WebGLBuffer
  programs: Record<keyof typeof SHADERS, Program>
  parallel: KHR_parallel_shader_compile | null
  /** Linked and checked */
  ready: boolean
}

// Browsers allow few WebGL contexts per page, so all elements share one
let studio: Studio | undefined
let refused = false
let users = 0

/** Not every device that offers half-float targets can draw to all of them */
function canDraw(gl: WebGL2RenderingContext) {
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return false
  const tex = gl.createTexture()
  const fbo = gl.createFramebuffer()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
  const fine = ([[gl.R16F, gl.RED], [gl.RG16F, gl.RG]] as const).every(([format, layout]) => {
    gl.texImage2D(gl.TEXTURE_2D, 0, format, 4, 4, 0, layout, gl.HALF_FLOAT, null)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
  })
  gl.deleteFramebuffer(fbo)
  gl.deleteTexture(tex)
  return fine || gl.isContextLost()
}

function openStudio(): Studio | undefined {
  if (studio && !studio.gl.isContextLost()) return studio
  if (refused) return undefined
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: true })
  if (!gl || !canDraw(gl)) {
    refused = true
    return undefined
  }
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    return s
  }
  // Nothing is asked about them here: that would make each one wait for the one before
  const programs = Object.fromEntries(Object.entries(SHADERS).map(([name, [frag, vert = VERT]]) => {
    const id = gl.createProgram()!
    gl.attachShader(id, compile(gl.VERTEX_SHADER, vert))
    gl.attachShader(id, compile(gl.FRAGMENT_SHADER, frag))
    ;['corner', 'spot', 'give'].forEach((attr, i) => gl.bindAttribLocation(id, i, attr))
    gl.linkProgram(id)
    return [name, { id, at: new Map() }]
  })) as Studio['programs']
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
  return studio = { gl, canvas, quad, splats, spots, programs, parallel: gl.getExtension('KHR_parallel_shader_compile'), ready: false }
}

/** Compiles the shaders ahead of the first burst, which they would hold up; false while that is still going on */
export function warm(): boolean {
  const s = openStudio()
  if (!s || s.ready) return true
  const { gl, parallel } = s
  const all = Object.values(s.programs)
  if (parallel && !all.every(p => gl.getProgramParameter(p.id, parallel.COMPLETION_STATUS_KHR))) return false
  if (!all.every(p => gl.getProgramParameter(p.id, gl.LINK_STATUS)) && !gl.isContextLost()) {
    refused = true
    studio = undefined
  }
  return s.ready = true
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

/** One frame's worth of instructions for the flow */
export interface Stir {
  dt: number
  time: number
  /** Passes that solve the pressure, up to the full number */
  solves: number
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
  /** `ahead`: seconds since the last step */
  show: (f: Frame, look: Look, ahead: number) => void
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
  private walls: Target
  private light: Target
  /** Per tile: ink in it now, and ink in it after this step */
  private filled: Target
  private busy: Target
  /** The obstacles as they were baked */
  private baked = new Float32Array(MAX_SOLIDS * 6)
  private spots = new Float32Array(MAX_SPLATS * STRIDE)
  private count = 0
  private readonly gw: number
  private readonly gh: number
  private readonly cell: number
  private readonly fine: number

  /** `from`: a flow of the same size that this one goes on with, on grids of its own */
  static open(w: number, h: number, grade: Grade, from?: Fluid) {
    const s = warm() ? openStudio() : undefined
    if (!s?.ready) return undefined
    const made = new Fluid(s, w, h, grade)
    if (from?.s === s) made.adopt(from)
    return made
  }

  private constructor(private s: Studio, readonly w: number, readonly h: number, readonly grade: Grade) {
    users++
    this.cell = Math.max(grade.cell, Math.sqrt(w * h / grade.cells))
    this.gw = Math.ceil(w / this.cell)
    this.gh = Math.ceil(h / this.cell)
    // Ink cells per px
    this.fine = Math.min(grade.fine, Math.sqrt(grade.inks / (w * h)))
    const { gl } = s
    const v = () => this.target(this.gw, this.gh, gl.RG16F, gl.RG)
    const one = () => this.target(this.gw, this.gh, gl.R16F, gl.RED)
    const d = () => this.target(Math.ceil(w * this.fine), Math.ceil(h * this.fine), gl.R16F, gl.RED)
    this.vel = [v(), v()]
    this.dye = [d(), d()]
    this.pressure = [one(), one()]
    this.divergence = one()
    this.walls = this.target(this.gw, this.gh, gl.R8, gl.RED, gl.UNSIGNED_BYTE)
    const [{ w: dw, h: dh }] = this.dye
    this.light = this.target(Math.ceil(dw * LIT), Math.ceil(dh * LIT), gl.R16F, gl.RED)
    const t = () => this.target(Math.ceil(dw / TILE), Math.ceil(dh / TILE), gl.R8, gl.RED, gl.UNSIGNED_BYTE)
    this.filled = t()
    this.busy = t()
  }

  get lost() {
    return this.s.gl.isContextLost()
  }

  private target(w: number, h: number, format: number, layout: number, type: number = this.s.gl.HALF_FLOAT): Target {
    const { gl } = this.s
    const tex = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, format, w, h, 0, layout, type, null)
    const fbo = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    return { tex, fbo, w, h }
  }

  /** Takes over the ink and the movement of another flow */
  private adopt(old: Fluid) {
    const { gl } = this.s
    // Both grids are rounded up to whole cells, so they end at different places
    const x = old.gw * old.cell / (this.gw * this.cell)
    const y = old.gh * old.cell / (this.gh * this.cell)
    for (const [a, b] of [[old.vel[0], this.vel[0]], [old.dye[0], this.dye[0]]] as const) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, a.fbo)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b.fbo)
      gl.blitFramebuffer(0, 0, a.w, a.h, 0, 0, Math.round(b.w * x), Math.round(b.h * y), gl.COLOR_BUFFER_BIT, gl.LINEAR)
    }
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

  private aim(p: Program, to: Target, cell: number) {
    const { gl } = this.s
    gl.uniform2f(this.loc(p, 'size'), to.w, to.h)
    gl.uniform1f(this.loc(p, 'cell'), cell)
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo)
    gl.viewport(0, 0, to.w, to.h)
  }

  /** Fills the target; `over` draws onto what is there, and otherwise the GPU need not load that */
  private pass(p: Program, to: Target, cell = this.cell, over = false) {
    const { gl } = this.s
    this.aim(p, to, cell)
    if (!over) gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0])
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  /** Draws the tiles with ink and leaves the rest empty */
  private tiles(p: Program, place: [number, number, number, number]) {
    const { gl } = this.s
    gl.uniform4fv(this.loc(p, 'place'), place)
    gl.uniform2f(this.loc(p, 'tile'), TILE / this.dye[0].w, TILE / this.dye[0].h)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.busy.w * this.busy.h)
  }

  private solids(p: Program, o: Stir) {
    const { gl } = this.s
    gl.uniform4fv(this.loc(p, 'boxes'), o.boxes)
    gl.uniform2fv(this.loc(p, 'boxInfo'), o.boxInfo)
  }

  /** Marks the cells that stand in the flow, only when an element has moved, come or gone */
  private bake(o: Stir) {
    const { baked } = this
    const split = o.boxes.length
    if (o.boxes.every((v, i) => v === baked[i]) && o.boxInfo.every((v, i) => v === baked[split + i])) return
    baked.set(o.boxes)
    baked.set(o.boxInfo, split)
    const p = this.use('bake')
    this.solids(p, o)
    this.pass(p, this.walls)
  }

  step(o: Stir) {
    const { s, vel, dye, pressure, busy, cell } = this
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

    this.bake(o)
    this.pass(this.use('filled', [['dye', dye[0]]]), this.filled)

    let p = this.use('move', [['vel', vel[0]], ['dye', dye[0]], ['walls', this.walls]])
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

    // Each pass takes its share of the pressure two passes back off the new one; that one still lies in the target
    gl.blendEquation(gl.FUNC_SUBTRACT)
    gl.blendFunc(gl.ONE, gl.CONSTANT_COLOR)
    for (let i = 0; i < o.solves; i++) {
      p = this.use('pressure', [['pressure', pressure[0]], ['divergence', this.divergence], ['walls', this.walls]])
      // The last step's pressure is a good start once it is damped
      gl.uniform1f(this.loc(p, 'keep'), i ? 1 : KEEP)
      gl.uniform1f(this.loc(p, 'weight'), WEIGHTS[i]!)
      if (i === 1) gl.enable(gl.BLEND)
      const back = (WEIGHTS[i]! - 1) * (i === 1 ? KEEP : 1)
      gl.blendColor(back, back, back, back)
      this.pass(p, pressure[1], cell, i > 0)
      pressure.reverse()
    }
    gl.disable(gl.BLEND)
    gl.blendEquation(gl.FUNC_ADD)

    p = this.use('project', [['vel', vel[0]], ['pressure', pressure[0]], ['walls', this.walls]])
    this.pass(p, vel[1])
    vel.reverse()

    const [from, to] = dye
    const grain = this.gw * cell / to.w
    p = this.use('near', [['filled', this.filled], ['vel', vel[0]]])
    gl.uniform2f(this.loc(p, 'tile'), TILE / to.w, TILE / to.h)
    gl.uniform2f(this.loc(p, 'reach'), o.dt / (this.gw * cell), o.dt / (this.gh * cell))
    this.pass(p, busy)

    p = this.use('carry', [['vel', vel[0]], ['dye', from], ['busy', busy]])
    this.solids(p, o)
    gl.uniform1f(this.loc(p, 'dt'), o.dt)
    gl.uniform1f(this.loc(p, 'fade'), o.fade)
    gl.uniform1f(this.loc(p, 'thin'), o.thin)
    // Strength per second instead of per velocity cell
    gl.uniform4f(this.loc(p, 'source'), o.source[0]!, o.source[1]!, o.source[2]! || 1, o.source[3]! / cell)
    this.aim(p, to, grain)
    this.tiles(p, [2, 2, -1, -1])
    if (o.releases.length) {
      p = this.use('release')
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.enable(gl.SCISSOR_TEST)
      for (const { box, look, holes, soft, amount } of o.releases) {
        this.crop(box, grain)
        gl.uniform4fv(this.loc(p, 'veil'), box)
        gl.uniform4fv(this.loc(p, 'look'), look)
        gl.uniform3fv(this.loc(p, 'holes'), holes)
        gl.uniform1f(this.loc(p, 'soft'), soft)
        gl.uniform1f(this.loc(p, 'amount'), amount)
        this.pass(p, to, grain, true)
      }
      gl.disable(gl.BLEND)
      gl.bindFramebuffer(gl.FRAMEBUFFER, busy.fbo)
      gl.clearColor(1, 1, 1, 1)
      for (const { box } of o.releases) {
        this.crop(box, grain * TILE)
        gl.clear(gl.COLOR_BUFFER_BIT)
      }
      gl.disable(gl.SCISSOR_TEST)
    }
    dye.reverse()

    p = this.use('light', [['dye', to], ['busy', busy]])
    this.aim(p, this.light, this.gw * cell / this.light.w)
    this.tiles(p, [2, 2, -1, -1])
  }

  /** Limits drawing to the cells of a box */
  private crop([x, y, w, h]: Release['box'], cell: number) {
    this.s.gl.scissor(Math.floor((x - w) / cell) - 1, Math.floor((y - h) / cell) - 1, Math.ceil(2 * w / cell) + 3, Math.ceil(2 * h / cell) + 3)
  }

  /** Lights the ink and draws it on a 2D canvas covering the same area */
  show({ ctx, view }: Frame, look: Look, ahead: number) {
    const { gl, canvas, quad } = this.s
    const { width: w, height: h } = ctx.canvas
    // The shared canvas only grows, as resizing it every frame would be slow
    if (canvas.width < w || canvas.height < h) {
      canvas.width = Math.max(canvas.width, w)
      canvas.height = Math.max(canvas.height, h)
    }
    const p = this.use('show', [['dye', this.dye[0]], ['light', this.light], ['vel', this.vel[0]], ['busy', this.busy]])
    const c3 = (name: string, c: Rgb) => gl.uniform3f(this.loc(p, name), c.r / 255, c.g / 255, c.b / 255)
    c3('deep', look.deep)
    c3('base', look.base)
    c3('lit', look.lit)
    gl.uniform1f(this.loc(p, 'body'), look.body)
    gl.uniform1f(this.loc(p, 'gloss'), look.gloss)
    gl.uniform4fv(this.loc(p, 'view'), view)
    gl.uniform4fv(this.loc(p, 'fades'), look.fades)
    gl.uniform1f(this.loc(p, 'ahead'), ahead)
    gl.uniform2f(this.loc(p, 'size'), this.dye[0].w, this.dye[0].h)
    gl.uniform1f(this.loc(p, 'cell'), this.gw * this.cell / this.dye[0].w)
    gl.bindVertexArray(quad)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, canvas.height - h, w, h)
    gl.disable(gl.BLEND)
    // The canvas has y up, and the grid is rounded up to whole cells, so it reaches a little past the canvas.
    // Emptying all of it also removes another element's last frame, which would bleed in at the edge
    this.tiles(p, [2 * this.gw * this.cell / this.w, -2 * this.gh * this.cell / this.h, -1, 1])
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(canvas, 0, 0, w, h, 0, 0, w, h)
  }

  free() {
    const { gl, canvas } = this.s
    for (const t of [...this.vel, ...this.dye, ...this.pressure, this.divergence, this.walls, this.light, this.filled, this.busy]) {
      gl.deleteTexture(t.tex)
      gl.deleteFramebuffer(t.fbo)
    }
    users--
    if (!users) canvas.width = canvas.height = 1
  }
}
