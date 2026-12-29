import type { Rgb } from './colour'
import type { Sheet } from './paper'
import type { Box, View } from './stage'
import { aim, Area, HERE, LAY_VERTEX, Lens as Blur, ON_PANE, paneOf, roomFor, Soft, type Pane, type Program } from '../lens'
import { clamp, rotate, type Vec } from './math'

export interface Frame {
  ctx: CanvasRenderingContext2D
  dpr: number
  view: View
  /** Width in px of the fade along the left, top, right and bottom side */
  fades: [number, number, number, number]
  boxes: Box[]
  dark: boolean
  /** Everything in focus and a simpler shadow, for a slow device */
  lite: boolean
}

/** How an effect is seen: the eye's distance and what is out of focus */
export interface Lens {
  deep: number
  /** z where paper behind the focus starts to blur and is fully blurred, and the blur in px */
  far: [from: number, to: number, blur: number]
  near: [from: number, to: number, blur: number]
}

const MAX_BOXES = 4
/** Blur of the shadows in px */
const SHADOW = 4.5
/** Room in px round a piece for its soft edge */
const EDGE = 3
const SHEET = 20
/** Points along a ribbon; two vertices each */
export const ALONG = 170
const RIBBON = 12
const MAX_RIBBONS = 26

/** What one frame shows, refilled every time */
export class Picture {
  sheets = new Float32Array(SHEET * 128)
  count = 0
  ribbons = new Float32Array(0)
  strips = 0

  reset() {
    this.count = this.strips = 0
  }

  sheet(s: Sheet, x: number, y: number, z: number, alpha: number) {
    if ((this.count + 1) * SHEET > this.sheets.length) {
      const more = new Float32Array(this.sheets.length * 2)
      more.set(this.sheets)
      this.sheets = more
    }
    const o = this.count++ * SHEET
    const d = this.sheets
    d[o] = x
    d[o + 1] = y
    d[o + 2] = z
    d[o + 3] = alpha
    d.set(s.turn, o + 4)
    d[o + 8] = s.wide
    d[o + 9] = s.long
    d[o + 10] = s.bend
    d[o + 11] = s.skew
    d.set(s.tint, o + 12)
    d[o + 15] = s.foil
    d[o + 16] = s.seed
    d[o + 17] = s.disc ? 1 : 0
  }

  /** Room for the vertices of one more ribbon; undefined when there are too many */
  ribbon(): { data: Float32Array, at: number } | undefined {
    if (this.strips >= MAX_RIBBONS) return undefined
    const size = ALONG * 2 * RIBBON
    if ((this.strips + 1) * size > this.ribbons.length) {
      const more = new Float32Array(Math.min(MAX_RIBBONS, this.strips * 2 + 4) * size)
      more.set(this.ribbons)
      this.ribbons = more
    }
    return { data: this.ribbons, at: this.strips++ * size }
  }
}

const HEAD = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uSize, uOff, uEye, uFar, uNear;
uniform float uDark, uDeep, uShade;
uniform int uLayer;
uniform vec4 uFade;
uniform vec4 uBox[${MAX_BOXES}];
uniform float uRound[${MAX_BOXES}];
uniform int uBoxes;
`

const PLACE = `${ON_PANE}
vec4 place(vec3 p) {
  vec2 c;
  // A shadow falls down and to the right on the plane of the element
  if (uLayer == 2) c = p.xy + vec2(.8, 1.6) + max(p.z, 0.) * vec2(.2, .42);
  else c = uEye + (p.xy - uEye) / (1. - clamp(p.z / uDeep, -2., .7));
  return vec4(onPane(c - uOff), clamp(-p.z / 900., -.99, .99), 1.);
}
vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`

const SURROUND = `${HERE}
float border(vec2 p) {
  vec4 m = smoothstep(vec4(-.01), uFade, vec4(p, uSize - p));
  return m.x * m.y * m.z * m.w;
}
float inside(vec2 p) {
  float on = 0.;
  for (int i = 0; i < uBoxes; i++) {
    vec2 q = abs(p + uOff - uBox[i].xy) - uBox[i].zw + uRound[i];
    on = max(on, smoothstep(.6, -.6, length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRound[i]));
  }
  return on;
}
/** Behind the element nothing shows; out of focus is drawn in a layer of its own */
float shown(float z) {
  float far = 1. - smoothstep(uFar.y, uFar.x, z), near = smoothstep(uNear.x, uNear.y, z);
  float share = uLayer == 3 ? 1. : uLayer == 0 ? 1. - max(far, near) : uLayer == 1 ? near : uLayer == -1 ? far : step(0., z) / (1. + max(z, 0.) * .022);
  vec2 p = here();
  return share * border(p) * (z < 0. ? 1. - inside(p) : 1.);
}`

// Matt paper scatters the light on its lit side and lets a little through; foil mirrors a simple studio
const LIGHT = `
const vec3 KEY = vec3(-.42, -.66, .62);
vec3 studio(vec3 r) {
  float box = smoothstep(.62, .93, dot(r, KEY));
  float strip = exp(-pow((r.x - .52) / .13, 2.)) * smoothstep(-.5, .3, r.z);
  float sky = smoothstep(.5, -.9, r.y);
  return vec3(mix(.28, .40, 1. - uDark) + .42 * sky + .5 * strip + 1.5 * box);
}
vec3 light(vec3 tint, vec3 n, float foil, float seed, vec2 at) {
  float back = step(n.z, 0.);
  vec3 face = n * (1. - 2. * back);
  float grey = dot(tint, vec3(.3, .59, .11));
  // Very pale paper needs a little more body on a light page
  tint *= 1. - (1. - uDark) * .10 * smoothstep(.72, .95, grey);
  vec3 paper = mix(tint, mix(tint, vec3(1.), .22), back * .8);
  float d = dot(face, KEY);
  float sky = .5 - .5 * face.y;
  vec3 warm = vec3(1.05, 1., .94), cool = vec3(.93, .96, 1.05);
  // Shade deepens the colour of paper more than it greys it
  vec3 dyed = pow(max(paper, vec3(.02)), vec3(1. + .55 * smoothstep(.45, -.3, d)));
  vec3 lit = dyed * (cool * (mix(.74, .42, uDark) + .18 * sky) + warm * mix(.27, .64, uDark) * max(d, 0.));
  lit += dyed * paper * warm * .30 * max(-d, 0.);
  float h = max(dot(face, normalize(KEY + vec3(0., 0., 1.))), 0.);
  lit += (vec3(1.) * .7 + tint * .3) * (pow(h, 60.) * .5 + pow(h, 12.) * .12);
  if (foil < 0.) {
    // Light gets through tissue from either side, so it hardly has a dark one
    vec3 thin = mix(paper, tint * mix(1., .9, uDark), .35) * (mix(.86, .66, uDark) + .06 * sky + mix(.16, .34, uDark) * abs(d));
    lit = mix(lit, thin + (pow(h, 40.) * .22), -foil);
  }
  if (foil > .01) {
    vec3 m = normalize(face + .08 * vec3(sin(at.y * 1.9 + seed), cos(at.x * 1.4 + at.y * 1.1 + seed * 3.), 0.));
    vec3 r = vec3(0., 0., -1.) + 2. * m.z * m;
    vec3 s = studio(r);
    vec3 metal = mix(tint, vec3(1.), .12) * s + vec3(.55) * pow(max(s.x - .9, 0.), 1.6);
    lit = mix(lit, metal, foil);
  }
  return lit;
}`

const SHEET_VERTEX = `${HEAD}
layout(location=0) in vec2 at;
layout(location=1) in vec4 iSpot;
layout(location=2) in vec4 iTurn;
layout(location=3) in vec4 iForm;
layout(location=4) in vec4 iTint;
layout(location=5) in vec4 iMore;
out vec3 vNormal;
out vec2 vAt;
out float vZ;
flat out vec4 vTint;
flat out vec3 vMore;
${PLACE}
void main() {
  // The sheet is part of a cylinder; its axis lies a little askew
  vec2 p = at * iForm.xy, along = vec2(sin(iForm.w), cos(iForm.w));
  float s = dot(p, along);
  float k = iForm.z / (2. * iForm.y);
  k += k < 0. ? -1e-4 : 1e-4;
  float a = k * s;
  vec3 q = vec3(p + along * (sin(a) / k - s), (1. - cos(a)) / k - k * iForm.y * iForm.y / 6.);
  vNormal = turn(iTurn, vec3(-along * sin(a), cos(a)));
  vAt = at;
  vTint = iTint;
  vMore = vec3(iMore.xy, iSpot.w);
  vZ = iSpot.z;
  gl_Position = place(turn(iTurn, q) + iSpot.xyz);
}`

const SHEET_FRAGMENT = `${HEAD}${SURROUND}${LIGHT}
in vec3 vNormal;
in vec2 vAt;
in float vZ;
flat in vec4 vTint;
flat in vec3 vMore;
out vec4 color;
void main() {
  float r = length(vAt);
  float alpha = vMore.z * shown(vZ) * (vMore.y > .5 ? clamp((1. - r) / max(fwidth(r), 1e-3) + .5, 0., 1.) : 1.);
  if (alpha < .004) discard;
  if (uLayer == 2) { color = vec4(0., 0., 0., alpha); return; }
  vec3 lit = light(vTint.rgb, normalize(vNormal), vTint.a, vMore.x, vAt);
  color = vec4(clamp(lit, 0., 1.) * alpha, alpha);
}`

const RIBBON_VERTEX = `${HEAD}
layout(location=0) in vec4 iSpot;
layout(location=1) in vec4 iNormal;
layout(location=2) in vec4 iTint;
out vec3 vNormal;
out float vAcross, vZ;
out vec4 vTint;
${PLACE}
void main() {
  vNormal = iNormal.xyz;
  vAcross = iNormal.w;
  vTint = vec4(iTint.rgb, iSpot.w);
  vZ = iSpot.z;
  gl_Position = place(iSpot.xyz);
}`

const RIBBON_FRAGMENT = `${HEAD}${SURROUND}${LIGHT}
in vec3 vNormal;
in float vAcross, vZ;
in vec4 vTint;
out vec4 color;
void main() {
  float alpha = vTint.a * shown(vZ);
  if (alpha < .004) discard;
  if (uLayer == 2) { color = vec4(0., 0., 0., alpha); return; }
  vec3 n = normalize(vNormal);
  vec3 lit = light(vTint.rgb, n, 0., 0., vec2(0.));
  // The inside of a curl gets less light
  lit *= n.z < 0. ? .80 : 1.;
  color = vec4(clamp(lit, 0., 1.) * alpha, alpha);
}`

/** A shadow only shows where something catches it */
const SHADE_FRAGMENT = `${HEAD}${SURROUND}
in vec2 vAt;
uniform sampler2D uSoft;
out vec4 color;
void main() {
  float a = texture(uSoft, vAt).a * mix(uShade * (1. - uDark) * .3, uShade, inside(here()));
  color = vec4(vec3(.10, .07, .12) * (1. - uDark) * a, a);
}`

/** What is drawn together: its own sheets, and whether a ribbon reaches it */
interface Layer { which: number, soft: Soft | undefined, data: Float32Array, first: number, count: number, strips: boolean }
const layerOf = (which: number, soft: boolean): Layer => ({ which, soft: soft ? new Soft() : undefined, data: new Float32Array(0), first: 0, count: 0, strips: false })

/** One WebGL context for every confetti on the page; each copies its part onto its own 2D canvas */
export class Painter {
  users = 0
  private readonly cv = document.createElement('canvas')
  private readonly gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true, stencil: false })
  private programs = new Map<string, Program | undefined>()
  private shape?: { vao: WebGLVertexArrayObject, buffer: WebGLBuffer, count: number, room: number }
  private strip?: { vao: WebGLVertexArrayObject, buffer: WebGLBuffer, room: number }
  private blur?: Blur
  /** Far, shadows, near and what is in focus */
  private readonly layers = [layerOf(-1, true), layerOf(2, true), layerOf(1, true), layerOf(0, false)] as const
  private readonly area = new Area()

  get lost() {
    return !!this.gl?.isContextLost()
  }

  get ok() {
    return !!this.gl && !this.lost
  }

  private program(name: string, vertex: string, fragment: string) {
    if (this.programs.has(name)) return this.programs.get(name)
    const gl = this.gl!
    const id = gl.createProgram()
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
        const { name: uniform } = gl.getActiveUniform(id, i)!
        made.at[uniform.replace('[0]', '')] = gl.getUniformLocation(id, uniform)
      }
    }
    this.programs.set(name, made)
    return made
  }

  private floats(count: number, slots: number, stride: number, first: number, each: number, skip = 0) {
    const gl = this.gl!
    for (let i = 0; i < slots; i++) {
      gl.enableVertexAttribArray(first + i)
      gl.vertexAttribPointer(first + i, count, gl.FLOAT, false, stride * 4, (skip * stride + i * count) * 4)
      gl.vertexAttribDivisor(first + i, each)
    }
  }

  /** A grid over −1…1 both ways, with room for the sheets */
  private grid() {
    if (this.shape) return this.shape
    const gl = this.gl!
    const [nu, nv] = [4, 8]
    const spots: number[] = []
    const order: number[] = []
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) spots.push(i / nu * 2 - 1, j / nv * 2 - 1)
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
    this.floats(2, 1, 2, 0, 0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(order), gl.STATIC_DRAW)
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    this.floats(4, SHEET / 4, SHEET, 1, 1)
    gl.bindVertexArray(null)
    return this.shape = { vao, buffer, count: order.length, room: 0 }
  }

  private strips() {
    if (this.strip) return this.strip
    const gl = this.gl!
    const order: number[] = []
    for (let s = 0; s < MAX_RIBBONS; s++) {
      for (let i = 0; i < ALONG - 1; i++) {
        const o = (s * ALONG + i) * 2
        order.push(o, o + 1, o + 2, o + 1, o + 3, o + 2)
      }
    }
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    this.floats(4, RIBBON / 4, RIBBON, 0, 0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(order), gl.STATIC_DRAW)
    gl.bindVertexArray(null)
    return this.strip = { vao, buffer, room: 0 }
  }

  private fill(m: { buffer: WebGLBuffer, room: number }, data: Float32Array, length: number) {
    const gl = this.gl!
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buffer)
    if (m.room < data.length) {
      m.room = data.length
      gl.bufferData(gl.ARRAY_BUFFER, m.room * 4, gl.DYNAMIC_DRAW)
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, length)
  }

  /** Sorts the sheets by layer, uploads them and finds out where each layer is touched */
  private sort(f: Frame, pic: Picture, lens: Lens, grid: { buffer: WebGLBuffer, room: number }) {
    const { layers, area } = this
    const { view, boxes, dark } = f
    const { sheets, count, ribbons, strips } = pic
    const [vw, vh] = [view.r - view.l, view.b - view.t]
    const eye = boxes[0] ?? { x: vw / 2, y: vh / 2 }
    area.reset()
    for (const layer of layers) {
      layer.count = 0
      layer.strips = false
      layer.soft?.reset(vw, vh)
      if (layer.data.length < count * SHEET) layer.data = new Float32Array(sheets.length)
    }
    const [far, shade, near, main] = layers
    const take = (layer: Layer, o: number) => {
      const to = layer.count++ * SHEET
      for (let i = 0; i < SHEET; i++) layer.data[to + i] = sheets[o + i]!
    }
    const zoom = (z: number) => 1 / (1 - clamp(z / lens.deep, -2, 0.7))
    /** The shadow of a point; on a dark page only the elements catch it */
    const drop = (x: number, y: number, z: number, reach: number) => {
      const wide = reach + SHADOW + EDGE
      x += 0.8 + z * 0.2
      y += 1.6 + z * 0.42
      let caught = !dark
      for (const b of boxes) if (Math.abs(x - b.x) < b.w / 2 + wide && Math.abs(y - b.y) < b.h / 2 + wide) caught = true
      if (!caught) return false
      shade.soft!.mark(x - view.l, y - view.t, wide)
      return true
    }

    for (let i = 0; i < count; i++) {
      const o = i * SHEET
      const x = sheets[o]!
      const y = sheets[o + 1]!
      const z = sheets[o + 2]!
      const size = Math.hypot(sheets[o + 8]!, sheets[o + 9]!)
      const k = zoom(z)
      const close = zoom(z + size)
      const sx = eye.x + (x - eye.x) * k - view.l
      const sy = eye.y + (y - eye.y) * k - view.t
      const reach = size * close + Math.max(Math.abs(x - eye.x), Math.abs(y - eye.y)) * (close - k)
      if (!f.lite && z < lens.far[0]) {
        far.soft!.mark(sx, sy, reach + lens.far[2] + EDGE)
        take(far, o)
      }
      if (!f.lite && z > lens.near[0]) {
        near.soft!.mark(sx, sy, reach + lens.near[2] + EDGE)
        take(near, o)
      }
      if (f.lite || (z > lens.far[1] && z < lens.near[1])) {
        area.add(sx, sy, reach + EDGE)
        take(main, o)
      }
      if (z >= 0 && drop(x, y, z, size * 1.4)) take(shade, o)
    }

    // Every third point of a ribbon, at one of its edges; the others lie within this reach
    const wide = 14
    for (let o = 0; o < strips * ALONG * 2 * RIBBON; o += RIBBON * 6) {
      const x = ribbons[o]!
      const y = ribbons[o + 1]!
      const z = ribbons[o + 2]!
      const k = zoom(z)
      const sx = eye.x + (x - eye.x) * k - view.l
      const sy = eye.y + (y - eye.y) * k - view.t
      area.add(sx, sy, wide)
      main.strips = true
      if (!f.lite && z < lens.far[0] + wide) {
        far.soft!.mark(sx, sy, wide + lens.far[2])
        far.strips = true
      }
      if (!f.lite && z > lens.near[0] - wide) {
        near.soft!.mark(sx, sy, wide + lens.near[2])
        near.strips = true
      }
      if (z > -wide && drop(x, y, Math.max(z, 0), wide)) shade.strips = true
    }

    const gl = this.gl!
    gl.bindBuffer(gl.ARRAY_BUFFER, grid.buffer)
    if (grid.room < count) {
      grid.room = sheets.length / SHEET
      gl.bufferData(gl.ARRAY_BUFFER, layers.length * grid.room * SHEET * 4, gl.DYNAMIC_DRAW)
    }
    layers.forEach((layer, i) => {
      layer.first = i * grid.room
      if (layer.count) gl.bufferSubData(gl.ARRAY_BUFFER, layer.first * SHEET * 4, layer.data, 0, layer.count * SHEET)
    })
  }

  draw(f: Frame, pic: Picture, lens: Lens) {
    if (!this.ok) return plain(f, pic, lens)
    const gl = this.gl!
    const { view, fades, boxes } = f
    const [vw, vh] = [view.r - view.l, view.b - view.t]
    const w = f.ctx.canvas.width
    const h = f.ctx.canvas.height
    const n = Math.min(boxes.length, MAX_BOXES)
    const spots = boxes.slice(0, MAX_BOXES).flatMap(b => [b.x, b.y, b.w / 2, b.h / 2])
    const rounds = boxes.slice(0, MAX_BOXES).map(b => b.r)

    const use = (p: Program | undefined, which: number, pane: Pane) => {
      if (!p) return false
      const { at } = p
      gl.useProgram(p.id)
      aim(gl, p, pane)
      gl.uniform2f(at.uSize ?? null, vw, vh)
      gl.uniform2f(at.uOff ?? null, view.l, view.t)
      gl.uniform2f(at.uEye ?? null, boxes[0]?.x ?? vw / 2, boxes[0]?.y ?? vh / 2)
      gl.uniform2f(at.uFar ?? null, lens.far[0], lens.far[1])
      gl.uniform2f(at.uNear ?? null, lens.near[0], lens.near[1])
      gl.uniform1f(at.uDeep ?? null, lens.deep)
      gl.uniform1f(at.uDark ?? null, f.dark ? 1 : 0)
      gl.uniform1f(at.uShade ?? null, f.dark ? 0.62 : 0.3)
      gl.uniform1i(at.uLayer ?? null, which)
      gl.uniform4f(at.uFade ?? null, ...fades)
      gl.uniform4fv(at.uBox ?? null, spots)
      gl.uniform1fv(at.uRound ?? null, rounds)
      gl.uniform1i(at.uBoxes ?? null, n)
      return true
    }

    const [far, shade, near, main] = this.layers
    const taps = f.lite ? 12 : 28
    const blur = this.blur ??= new Blur(gl, (...o) => this.program(...o), taps)
    const papers = this.program('sheet', SHEET_VERTEX, SHEET_FRAGMENT)
    const shadow = this.program('shade', LAY_VERTEX, SHADE_FRAGMENT)
    const ribbons = pic.strips ? this.program('ribbon', RIBBON_VERTEX, RIBBON_FRAGMENT) : undefined
    const grid = this.grid()
    const strips = this.strips()
    this.sort(f, pic, lens, grid)
    if (pic.strips) this.fill(strips, pic.ribbons, pic.strips * ALONG * 2 * RIBBON)

    const all = (layer: Layer, pane: Pane) => {
      const which = f.lite && layer === main ? 3 : layer.which
      if (layer.count && use(papers, which, pane)) {
        gl.bindVertexArray(grid.vao)
        gl.bindBuffer(gl.ARRAY_BUFFER, grid.buffer)
        this.floats(4, SHEET / 4, SHEET, 1, 1, layer.first)
        gl.drawElementsInstanced(gl.TRIANGLES, grid.count, gl.UNSIGNED_SHORT, 0, layer.count)
      }
      if (layer.strips && use(ribbons, which, pane)) {
        gl.bindVertexArray(strips.vao)
        gl.drawElements(gl.TRIANGLES, pic.strips * (ALONG - 1) * 6, gl.UNSIGNED_SHORT, 0)
      }
    }

    gl.clearColor(0, 0, 0, 0)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.disable(gl.DEPTH_TEST)
    for (const [layer, radius] of [[far, lens.far[2]], [shade, SHADOW], [near, lens.near[2]]] as const) {
      blur.prepare(layer.soft!, vw, vh, f.lite ? 0.45 : clamp(3.4 / radius, 0.3, 0.8), radius, pane => all(layer, pane), taps)
      this.area.join(layer.soft!.area)
    }

    const pane = paneOf(this.area, { w: vw, h: vh, pw: w, ph: h, scale: f.dpr })
    if (!pane) return
    const [cw, ch] = [roomFor(this.cv.width, pane.w, w), roomFor(this.cv.height, pane.h, h)]
    if (this.cv.width !== cw) this.cv.width = cw
    if (this.cv.height !== ch) this.cv.height = ch
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, pane.w, pane.h)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    blur.lay(far.soft!, pane)
    if (use(shadow, 2, pane)) blur.lay(shade.soft!, pane, shadow)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    all(main, pane)
    gl.disable(gl.DEPTH_TEST)
    blur.lay(near.soft!, pane)
    gl.bindVertexArray(null)
    // The depth is done with, so a phone needn't write it to memory
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH])
    f.ctx.drawImage(this.cv, 0, ch - pane.h, pane.w, pane.h, pane.x, pane.y, pane.w, pane.h)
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

const corner: Vec = [0, 0, 0]
const shade = (tint: ArrayLike<number>, o: number, z: number, alpha: number) => {
  const level = 0.55 + 0.45 * Math.abs(z)
  return `rgba(${tint[o]! * 255 * level | 0},${tint[o + 1]! * 255 * level | 0},${tint[o + 2]! * 255 * level | 0},${alpha})`
}

/** Without WebGL2: flat sheets and lines in one tone each */
function plain(f: Frame, pic: Picture, lens: Lens) {
  const { ctx, dpr, view, boxes } = f
  const eye = boxes[0]
  if (!eye) return
  const at = (x: number, y: number, z: number): [number, number] => {
    const k = 1 / (1 - clamp(z / lens.deep, -2, 0.7))
    return [eye.x + (x - eye.x) * k, eye.y + (y - eye.y) * k]
  }
  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, -view.l * dpr, -view.t * dpr)
  for (const behind of [true, false]) {
    for (let i = 0; i < pic.count; i++) {
      const d = pic.sheets.subarray(i * SHEET, (i + 1) * SHEET)
      if (d[2]! < 0 !== behind) continue
      const turn: [number, number, number, number] = [d[4]!, d[5]!, d[6]!, d[7]!]
      ctx.beginPath()
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        rotate(corner, turn, u * d[8]!, v * d[9]!, 0)
        ctx.lineTo(...at(d[0]! + corner[0], d[1]! + corner[1], d[2]! + corner[2]))
      }
      ctx.fillStyle = shade(d, 12, rotate(corner, turn, 0, 0, 1)[2], d[3]!)
      ctx.fill()
    }
    if (behind) {
      ctx.globalCompositeOperation = 'destination-out'
      ctx.beginPath()
      for (const b of boxes) ctx.roundRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, b.r)
      ctx.fillStyle = '#000'
      ctx.fill()
      ctx.globalCompositeOperation = 'source-over'
    }
  }
  for (let s = 0; s < pic.strips; s++) {
    const d = pic.ribbons.subarray(s * ALONG * 2 * RIBBON, (s + 1) * ALONG * 2 * RIBBON)
    ctx.beginPath()
    for (let i = 0; i < ALONG; i++) ctx.lineTo(...at(d[i * 24]!, d[i * 24 + 1]!, d[i * 24 + 2]!))
    ctx.lineWidth = 2.5
    ctx.strokeStyle = shade(d, 8, 0.8, d[3]!)
    ctx.stroke()
  }
  ctx.restore()
}

/** Writes both edges of a ribbon at one point along it */
export function edge(data: Float32Array, o: number, p: Vec, side: Vec, normal: Vec, tint: Rgb, alpha: number) {
  for (let k = 0; k < 2; k++) {
    const q = o + k * RIBBON
    const way = k ? 1 : -1
    data[q] = p[0] + side[0] * way
    data[q + 1] = p[1] + side[1] * way
    data[q + 2] = p[2] + side[2] * way
    data[q + 3] = alpha
    data[q + 4] = normal[0]
    data[q + 5] = normal[1]
    data[q + 6] = normal[2]
    data[q + 7] = way
    data[q + 8] = tint[0]
    data[q + 9] = tint[1]
    data[q + 10] = tint[2]
    data[q + 11] = 0
  }
}
