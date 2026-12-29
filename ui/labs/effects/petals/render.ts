import type { Bed, Frame, Rgb } from './stage'
import { clamp } from './stage'
import { aim, Area, HERE, Lens, ON_PANE, paneOf, roomFor, Soft, type Pane, type Program } from '../lens'

export const MAX_BEDS = 4
const VEIL_SIZE = 0.75
/** Depth where a piece starts to blur, where it is fully blurred, and the blur in px; the petal shaders have the same depths */
const FAR = [-34, -58, 3.2] as const
const NEAR = [46, 78, 5] as const
/** Room in px round a piece for its soft edge */
const EDGE = 3

export const HEAD = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uDark;
uniform vec4 uView, uFade;
uniform vec4 uBox[${MAX_BEDS}];
uniform float uRound[${MAX_BEDS}];
uniform int uBoxes;
`

export const PLACE = `${ON_PANE}
vec2 seen(vec3 p) { return uSize * .5 + (p.xy - uSize * .5) / (1. - clamp(p.z / 620., -1., .6)); }
float depth(float z) { return clamp(-z / 400., -.99, .99); }
vec4 place(vec3 p) { return vec4(onPane(seen(p)), depth(p.z), 1.); }
vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`

export const SURROUND = `${HERE}
out vec4 color;
/** Fades out where the canvas ends or a clipping parent would cut it off */
float border(vec2 p) {
  vec4 m = smoothstep(vec4(0.), uFade, vec4(p - uView.xy, uView.zw - p));
  return m.x * m.y * m.z * m.w;
}
/** 1 on an element, 0 beside it */
float inside(vec2 p) {
  float on = 0.;
  for (int i = 0; i < uBoxes; i++) {
    vec2 q = abs(p - uBox[i].xy) - uBox[i].zw + uRound[i];
    on = max(on, smoothstep(.6, -.6, length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRound[i]));
  }
  return on;
}
/** The element's own shade on what grows right behind its edge */
float tucked(vec2 p, float z) {
  if (z >= 0.) return 1.;
  float d = 1e3;
  for (int i = 0; i < uBoxes; i++) {
    vec2 q = abs(p - uBox[i].xy - vec2(1., 2.)) - uBox[i].zw + uRound[i];
    d = min(d, length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRound[i]);
  }
  return mix(mix(.8, .6, uDark), 1., smoothstep(-2., 7., d));
}
/** What is behind the element is hidden by it */
float shown(vec2 p, float z) { return border(p) * (z < 0. ? 1. - inside(p) : 1.); }
const vec3 KEY = vec3(-.44, -.62, .65);
const vec3 SUN = vec3(-.36, -.62, -.70);`

/** The petal program of an engine: its shape and its colouring, built on the shared GLSL below */
export interface PetalLook { name: string, vertex: string, fragment: string }

const STRAND_VERTEX = `${HEAD}
layout(location=0) in vec2 at;
layout(location=1) in vec4 iA;
layout(location=2) in vec4 iB;
layout(location=3) in vec4 iTint;
flat out vec4 vEnds;
flat out vec3 vRadii;
flat out vec4 vTint;
out float vZ;
out vec2 vP;
${PLACE}
vec2 upward(vec2 p) { return vec2(p.x, uSize.y - p.y); }
void main() {
  vec2 pa = upward(seen(iA.xyz)), pb = upward(seen(iB.xyz));
  vec2 along = pb - pa;
  float len = length(along);
  along = len > 1e-4 ? along / len : vec2(1., 0.);
  float r = max(iA.w, iB.w) + 1.;
  vec2 p = mix(pa - along * r, pb + along * r, at.y) + vec2(-along.y, along.x) * at.x * r;
  vEnds = vec4(pa, pb);
  vRadii = vec3(iA.w, iB.w, 1.);
  vTint = iTint;
  vZ = mix(iA.z, iB.z, at.y);
  vP = p;
  gl_Position = vec4(onPane(upward(p)), mix(depth(iA.z), depth(iB.z), at.y), 1.);
}`

const STRAND_FRAGMENT = `${HEAD}${SURROUND}
flat in vec4 vEnds;
flat in vec3 vRadii;
flat in vec4 vTint;
in float vZ;
in vec2 vP;
void main() {
  vec2 ab = vEnds.zw - vEnds.xy, ap = vP - vEnds.xy;
  float t = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-4), 0., 1.);
  float r = mix(vRadii.x, vRadii.y, t);
  float wide = max(r, .5 / uDpr);
  vec2 off = ap - ab * t;
  float d = length(off);
  float alpha = clamp(.5 - (d - wide) * uDpr, 0., 1.) * min(1., r / wide) * vTint.a * shown(here(), vZ);
  if (alpha < .004) discard;
  // Longer pieces are shaded as a tube, so the joints of a stem don't show
  float len = length(ab);
  if (len > r) off = vec2(-ab.y, ab.x) / len * dot(ap, vec2(-ab.y, ab.x) / len);
  vec2 s = off / wide * min(1., .96 * wide / max(length(off), 1e-4));
  vec3 n = normalize(vec3(s.x, -s.y, sqrt(max(1. - dot(s, s), .02))));
  float key = max((dot(n, KEY) + .35) / 1.35, 0.);
  float gloss = pow(max(dot(n, normalize(KEY + vec3(0., 0., 1.))), 0.), 22.);
  vec3 lit = vTint.rgb * (.42 + .16 * (-n.y) + .72 * key) + gloss * .28;
  color = vec4(min(lit, 1.) * alpha, alpha);
}`

const SHADE_VERTEX = `${HEAD}${ON_PANE}
layout(location=0) in vec2 at;
layout(location=1) in vec4 iSpot;
layout(location=2) in vec4 iForm;
layout(location=3) in vec4 iTint;
out vec2 vAt;
flat out vec4 vForm;
flat out vec4 vTint;
void main() {
  // iSpot: x, y and the long half axis; iForm: short half axis, softness, kind (shadow, glow)
  vec2 along = iSpot.zw, across = normalize(vec2(-along.y, along.x) + 1e-5) * iForm.x;
  vec2 q = vec2(at.x, at.y * 2. - 1.);
  vec2 p = iSpot.xy + (along * q.x + across * q.y) * 1.9;
  vAt = q * 1.9;
  vForm = iForm;
  vTint = iTint;
  gl_Position = vec4(onPane(p), 0., 1.);
}`

const SHADE_FRAGMENT = `${HEAD}${SURROUND}
in vec2 vAt;
flat in vec4 vForm;
flat in vec4 vTint;
void main() {
  vec2 p = here();
  float d = length(vAt);
  float soft = vForm.y;
  float body = smoothstep(1. + soft * .8, 1. - soft, d);
  float a = body * vTint.a * border(p);
  // Shadows fall on the element; the page lies further back and hardly catches them
  if (vForm.z < .5) color = vec4(vTint.rgb, 1.) * a * mix(.3, 1., inside(p));
  else color = vec4(vTint.rgb * body * body * vTint.a * border(p), 0.);
}`

/** Instances of one kind of piece, refilled every frame */
export class Batch {
  data: Float32Array
  count = 0
  constructor(readonly stride: number, room = 64) {
    this.data = new Float32Array(room * stride)
  }

  /** Offset of a new instance to write to */
  next() {
    if ((this.count + 1) * this.stride > this.data.length) {
      const more = new Float32Array(this.data.length * 2)
      more.set(this.data)
      this.data = more
    }
    return this.count++ * this.stride
  }
}

export class Pieces {
  readonly petals = new Batch(16, 256)
  readonly strands = new Batch(12, 256)
  readonly shades = new Batch(12, 128)
  reset() {
    this.petals.count = this.strands.count = this.shades.count = 0
  }

  shade(x: number, y: number, ax: number, ay: number, short: number, soft: number, glow: boolean, c: Rgb, alpha: number) {
    const o = this.shades.next()
    const d = this.shades.data
    d[o] = x
    d[o + 1] = y
    d[o + 2] = ax
    d[o + 3] = ay
    d[o + 4] = short
    d[o + 5] = soft
    d[o + 6] = glow ? 1 : 0
    d[o + 7] = 0
    d[o + 8] = c.r / 255
    d[o + 9] = c.g / 255
    d[o + 10] = c.b / 255
    d[o + 11] = alpha
  }

  strand(ax: number, ay: number, az: number, ar: number, bx: number, by: number, bz: number, br: number, r: number, g: number, b: number, alpha: number) {
    const o = this.strands.next()
    const d = this.strands.data
    d[o] = ax
    d[o + 1] = ay
    d[o + 2] = az
    d[o + 3] = ar
    d[o + 4] = bx
    d[o + 5] = by
    d[o + 6] = bz
    d[o + 7] = br
    d[o + 8] = r
    d[o + 9] = g
    d[o + 10] = b
    d[o + 11] = alpha
  }
}

/** Petals that are drawn together, on a grid of `cells` × `cells` */
interface Layer { side: number, cells: number, soft: Soft, petals: Batch }
const layerOf = (side: number, cells: number): Layer => ({ side, cells, soft: new Soft(), petals: new Batch(16) })
/** Length in canvas px up to which a petal takes the middle and the coarsest grid */
const SMALL = 30
const TINY = 13

interface Mesh { vao: WebGLVertexArrayObject | null, buffer: WebGLBuffer | null, indices: number, room: number }

/** One WebGL context for every instance on the page; each copies its part onto its own 2D canvas */
class Painter {
  readonly cv = document.createElement('canvas')
  readonly gl: WebGL2RenderingContext | null
  users = 0
  private programs = new Map<string, Program | undefined>()
  private meshes = new Map<string, Mesh>()
  private lens?: Lens
  /** The petals sorted by layer: far, near, and in focus by size */
  private readonly layers = [layerOf(-1, 8), layerOf(1, 8), layerOf(0, 10), layerOf(0, 6), layerOf(0, 4)] as const
  private readonly area = new Area()
  private boxes = new Float32Array(MAX_BEDS * 4)
  private rounds = new Float32Array(MAX_BEDS)
  private inks = [new Float32Array(MAX_BEDS * 3), new Float32Array(MAX_BEDS * 3), new Float32Array(MAX_BEDS * 3)]

  constructor() {
    this.gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true, stencil: false })
  }

  get lost() {
    return !!this.gl?.isContextLost()
  }

  get ok() {
    return !!this.gl && !this.lost
  }

  private program(name: string, vertex: string, fragment: string) {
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

  /** A grid over u −1…1, v 0…1 with room for instances of `parts` × 4 floats */
  private mesh(name: string, nu: number, nv: number, parts: number) {
    const found = this.meshes.get(name)
    if (found) return found
    const gl = this.gl!
    const spots: number[] = []
    const order: number[] = []
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) spots.push(i / nu * 2 - 1, j / nv)
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const o = j * (nu + 1) + i
        order.push(o, o + 1, o + nu + 1, o + 1, o + nu + 2, o + nu + 1)
      }
    }
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(spots), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(order), gl.STATIC_DRAW)
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    for (let i = 0; i < parts; i++) {
      gl.enableVertexAttribArray(i + 1)
      gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, parts * 16, i * 16)
      gl.vertexAttribDivisor(i + 1, 1)
    }
    gl.bindVertexArray(null)
    const made = { vao, buffer, indices: order.length, room: 0 }
    this.meshes.set(name, made)
    return made
  }

  private fill(m: Mesh, batch: Batch) {
    const gl = this.gl!
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buffer)
    if (m.room < batch.data.length) {
      m.room = batch.data.length
      gl.bufferData(gl.ARRAY_BUFFER, m.room * 4, gl.DYNAMIC_DRAW)
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.data, 0, batch.count * batch.stride)
  }

  private instances(m: Mesh, count: number) {
    const gl = this.gl!
    gl.bindVertexArray(m.vao)
    gl.drawElementsInstanced(gl.TRIANGLES, m.indices, gl.UNSIGNED_SHORT, 0, count)
  }

  /** Sorts the petals by layer (all in focus and none on the finest grid in the lighter version) and finds out where each layer is touched */
  private sort(f: Frame, pieces: Pieces, dpr: number) {
    const { layers, area } = this
    const { data: d, count, stride } = pieces.petals
    const [far, near, large, small, tiny] = layers
    for (const layer of layers) {
      layer.petals.count = 0
      if (layer.side) layer.soft.reset(f.w, f.h)
    }
    area.reset()
    const take = (layer: Layer, o: number) => {
      const to = layer.petals.next()
      for (let i = 0; i < stride; i++) layer.petals.data[to + i] = d[o + i]!
    }
    const zoom = (z: number) => 1 / (1 - clamp(z / 620, -1, 0.6))
    const [mx, my] = [f.w / 2, f.h / 2]
    for (let i = 0; i < count; i++) {
      const o = i * stride
      const x = d[o]! - mx
      const y = d[o + 1]! - my
      const z = d[o + 2]!
      const size = d[o + 3]!
      const a = d[o + 4]!
      const b = d[o + 5]!
      const c = d[o + 6]!
      const w = d[o + 7]!
      const curl = Math.min(Math.abs(d[o + 8]!), 2)
      const cup = d[o + 9]!
      const wide = d[o + 10]!
      // How far it comes forward and goes back, from its half length, half width and hollow
      const hollow = curl * 0.4 + cup * wide * wide + 0.1
      const thick = size * (0.65 * Math.abs(2 * (b * c + a * w)) + wide * Math.abs(2 * (a * c - b * w)) + hollow * Math.abs(1 - 2 * (a * a + b * b)))
      const k = zoom(z)
      const close = zoom(z + thick)
      const reach = size * Math.hypot(0.65, wide, hollow) * close + Math.max(Math.abs(x), Math.abs(y)) * (close - k)
      const sx = mx + x * k
      const sy = my + y * k
      if (!f.lite && z - thick < FAR[0]) {
        far.soft.mark(sx, sy, reach + FAR[2] + EDGE)
        take(far, o)
      }
      if (!f.lite && z + thick > NEAR[0]) {
        near.soft.mark(sx, sy, reach + NEAR[2] + EDGE)
        take(near, o)
      }
      if (f.lite || (z + thick > FAR[1] && z - thick < NEAR[1])) {
        area.add(sx, sy, reach + EDGE)
        // The pointed tip of a leaf (kind 1) shows a coarse grid much sooner than a round petal
        const long = size * close * dpr * (d[o + 13] === 1 ? 3 : 1)
        take(long > SMALL && !f.lite ? large : long > TINY ? small : tiny, o)
      }
    }
    const { strands, shades } = pieces
    const line = strands.data
    for (let o = 0; o < strands.count * strands.stride; o += strands.stride) {
      for (let e = o; e < o + 8; e += 4) {
        const k = zoom(line[e + 2]!)
        area.add(mx + (line[e]! - mx) * k, my + (line[e + 1]! - my) * k, line[e + 3]! * 1.5 + EDGE)
      }
    }
    const s = shades.data
    for (let o = 0; o < shades.count * shades.stride; o += shades.stride) {
      area.add(s[o]!, s[o + 1]!, (Math.hypot(s[o + 2]!, s[o + 3]!) + s[o + 4]!) * 1.9)
    }
  }

  draw(f: Frame, beds: Bed[], pieces: Pieces, look: PetalLook) {
    const gl = this.gl!
    const dpr = Math.min(f.dpr, 2, Math.sqrt((f.lite ? 900_000 : 1_600_000) / (f.w * f.h)))
    const w = Math.ceil(f.w * dpr)
    const h = Math.ceil(f.h * dpr)

    const [l, t, r, b] = f.view
    const fades = [l, t, r, b].map((side, i) => {
      // Close to a clipping parent the fade stays clear of the element itself
      const gaps = beds.map(o => i === 0 ? o.x - o.w / 2 - side : i === 1 ? o.y - o.h / 2 - side : i === 2 ? side - o.x - o.w / 2 : side - o.y - o.h / 2)
      return clamp(Math.min(...gaps) * 0.45, 4, 44)
    })
    const n = Math.min(beds.length, MAX_BEDS)
    for (let i = 0; i < n; i++) {
      const o = beds[i]!
      this.boxes.set([o.x, o.y, o.w / 2, o.h / 2], i * 4)
      this.rounds[i] = o.r
      ;[o.ink.pale, o.ink.base, o.ink.deep].forEach((c, k) => this.inks[k]!.set([c.r / 255, c.g / 255, c.b / 255], i * 3))
    }
    const use = (p: Program | undefined, pane: Pane) => {
      if (!p) return false
      const { at } = p
      gl.useProgram(p.id)
      aim(gl, p, pane)
      gl.uniform2f(at.uSize ?? null, f.w, f.h)
      gl.uniform1f(at.uDark ?? null, beds[0]?.ink.dark ? 1 : 0)
      gl.uniform4f(at.uView ?? null, l, t, r, b)
      gl.uniform4fv(at.uFade ?? null, fades)
      gl.uniform4fv(at.uBox ?? null, this.boxes)
      gl.uniform1fv(at.uRound ?? null, this.rounds)
      gl.uniform1i(at.uBoxes ?? null, n)
      gl.uniform3fv(at.uPale ?? null, this.inks[0]!)
      gl.uniform3fv(at.uBase ?? null, this.inks[1]!)
      gl.uniform3fv(at.uDeep ?? null, this.inks[2]!)
      return true
    }

    const petal = this.program(`petal-${look.name}`, look.vertex, look.fragment)
    // Without blurred layers the lens isn't even compiled
    const lens = f.lite ? undefined : this.lens ??= new Lens(gl, (...o) => this.program(...o))
    this.sort(f, pieces, dpr)
    const [far, near, ...focus] = this.layers
    const all = (layer: Layer, pane: Pane) => {
      if (!layer.petals.count || !use(petal, pane)) return
      gl.uniform1f(petal!.at.uLayer ?? null, f.lite ? 2 : layer.side)
      // A buffer for each layer, so none is refilled while an earlier draw still needs it
      const m = this.mesh(`petal${this.layers.indexOf(layer)}`, layer.cells, layer.cells, 4)
      this.fill(m, layer.petals)
      this.instances(m, layer.petals.count)
    }

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.clearColor(0, 0, 0, 0)
    gl.disable(gl.DEPTH_TEST)
    for (const [layer, radius] of [[far, FAR[2]], [near, NEAR[2]]] as const) {
      lens?.prepare(layer.soft, f.w, f.h, VEIL_SIZE, radius, pane => all(layer, pane))
      this.area.join(layer.soft.area)
    }

    const pane = paneOf(this.area, { w: f.w, h: f.h, pw: w, ph: h, scale: dpr })
    if (!pane) return
    const [cw, ch] = [roomFor(this.cv.width, pane.w, w), roomFor(this.cv.height, pane.h, h)]
    if (this.cv.width !== cw) this.cv.width = cw
    if (this.cv.height !== ch) this.cv.height = ch
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, pane.w, pane.h)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    lens?.lay(far.soft, pane)
    if (pieces.shades.count && use(this.program('shade', SHADE_VERTEX, SHADE_FRAGMENT), pane)) {
      const m = this.mesh('shade', 1, 1, 3)
      this.fill(m, pieces.shades)
      this.instances(m, pieces.shades.count)
    }
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    for (const layer of focus) all(layer, pane)
    if (pieces.strands.count && use(this.program('strand', STRAND_VERTEX, STRAND_FRAGMENT), pane)) {
      gl.depthMask(false)
      const m = this.mesh('strand', 1, 1, 3)
      this.fill(m, pieces.strands)
      this.instances(m, pieces.strands.count)
      gl.depthMask(true)
    }
    gl.disable(gl.DEPTH_TEST)
    lens?.lay(near.soft, pane)
    gl.bindVertexArray(null)
    // The depth is done with, so a phone needn't write it to memory
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH])
    f.ctx.drawImage(this.cv, 0, ch - pane.h, pane.w, pane.h, pane.x / dpr, pane.y / dpr, pane.w / dpr, pane.h / dpr)
  }

  leave() {
    this.users--
    if (!this.users) this.cv.width = this.cv.height = 1
  }
}

let painter: Painter | undefined
export function sharedPainter() {
  if (!painter || (!painter.ok && !painter.users) || painter.lost) painter = new Painter()
  return painter
}
export type { Painter }

/** Without WebGL: a soft halo and nothing else */
export function plainHalo(f: Frame, bed: Bed, level: number) {
  const { r, g, b } = bed.ink.base
  for (const [width, alpha] of [[22, 0.06], [13, 0.09], [6, 0.16], [1.5, 0.6]] as const) {
    f.ctx.beginPath()
    f.ctx.roundRect(bed.x - bed.w / 2, bed.y - bed.h / 2, bed.w, bed.h, bed.r)
    f.ctx.lineWidth = width
    f.ctx.strokeStyle = `rgba(${r},${g},${b},${alpha * level})`
    f.ctx.stroke()
  }
}
