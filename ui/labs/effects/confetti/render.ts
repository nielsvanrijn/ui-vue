import type { Rgb } from './colour'
import type { Sheet } from './paper'
import type { Box, View } from './stage'
import { clamp, rotate, type Vec } from './math'

export interface Frame {
  ctx: CanvasRenderingContext2D
  dpr: number
  view: View
  /** Width in px of the fade along the left, top, right and bottom side */
  fades: [number, number, number, number]
  boxes: Box[]
  dark: boolean
}

/** How an effect is seen: the eye's distance and what is out of focus */
export interface Lens {
  deep: number
  /** z where paper behind the focus starts to blur and is fully blurred, and the blur in px */
  far: [from: number, to: number, blur: number]
  near: [from: number, to: number, blur: number]
}

const MAX_BOXES = 4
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
uniform float uDpr, uDark, uDeep, uShade;
uniform int uLayer;
uniform vec4 uFade;
uniform vec4 uBox[${MAX_BOXES}];
uniform float uRound[${MAX_BOXES}];
uniform int uBoxes;
`

const PLACE = `
vec4 place(vec3 p) {
  vec2 c;
  // A shadow falls down and to the right on the plane of the element
  if (uLayer == 2) c = p.xy + vec2(.8, 1.6) + max(p.z, 0.) * vec2(.2, .42);
  else c = uEye + (p.xy - uEye) / (1. - clamp(p.z / uDeep, -2., .7));
  c = (c - uOff) / uSize * 2. - 1.;
  return vec4(c.x, -c.y, clamp(-p.z / 900., -.99, .99), 1.);
}
vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`

const SURROUND = `
vec2 here() { vec2 p = gl_FragCoord.xy / uDpr; return vec2(p.x, uSize.y - p.y); }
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
  float share = uLayer == 0 ? 1. - max(far, near) : uLayer == 1 ? near : uLayer == -1 ? far : step(0., z) / (1. + max(z, 0.) * .022);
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

const FULL_VERTEX = `#version 300 es
layout(location=0) in vec2 at;
out vec2 vAt;
void main() { vAt = at * .5 + .5; gl_Position = vec4(at, 0., 1.); }`

/** Spreads a small layer through a round lens; a shadow only shows where something catches it */
const LENS_FRAGMENT = `${HEAD}${SURROUND}
in vec2 vAt;
uniform sampler2D uLoose;
uniform vec2 uScale, uTexel;
uniform float uRadius;
out vec4 color;
void main() {
  vec4 sum = vec4(0.);
  vec2 q = vAt * uScale;
  for (int i = 0; i < 28; i++) {
    float r = sqrt((float(i) + .5) / 28.), a = float(i) * 2.399963;
    sum += texture(uLoose, clamp(q + vec2(cos(a), sin(a)) * r * uRadius * uTexel, vec2(0.), uScale - uTexel));
  }
  color = sum / 28.;
  if (uLayer == 2) {
    float a = color.a * mix(uShade * (1. - uDark) * .3, uShade, inside(here()));
    color = vec4(vec3(.10, .07, .12) * (1. - uDark) * a, a);
  }
}`

interface Program { id: WebGLProgram, at: Record<string, WebGLUniformLocation | null> }

/** One WebGL context for every confetti on the page; each copies its part onto its own 2D canvas */
export class Painter {
  users = 0
  private readonly cv = document.createElement('canvas')
  private readonly gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true, stencil: false })
  private programs = new Map<string, Program | undefined>()
  private shape?: { vao: WebGLVertexArrayObject, buffer: WebGLBuffer, count: number, room: number }
  private strip?: { vao: WebGLVertexArrayObject, buffer: WebGLBuffer, room: number }
  private loose?: { w: number, h: number, fbo: WebGLFramebuffer, tex: WebGLTexture }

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

  private floats(count: number, slots: number, stride: number, first: number, each: number) {
    const gl = this.gl!
    for (let i = 0; i < slots; i++) {
      gl.enableVertexAttribArray(first + i)
      gl.vertexAttribPointer(first + i, count, gl.FLOAT, false, stride * 4, i * count * 4)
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

  private layer(w: number, h: number) {
    if (this.loose && this.loose.w >= w && this.loose.h >= h) return this.loose
    const gl = this.gl!
    if (this.loose) {
      gl.deleteTexture(this.loose.tex)
      gl.deleteFramebuffer(this.loose.fbo)
      w = Math.max(w, this.loose.w)
      h = Math.max(h, this.loose.h)
    }
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE)
    for (const way of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, way, gl.LINEAR)
    const fbo = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    return this.loose = { w, h, fbo, tex }
  }

  draw(f: Frame, pic: Picture, lens: Lens) {
    if (!this.ok) return plain(f, pic, lens)
    const gl = this.gl!
    const { view, fades, boxes } = f
    const [vw, vh] = [view.r - view.l, view.b - view.t]
    const w = f.ctx.canvas.width
    const h = f.ctx.canvas.height
    if (this.cv.width < w) this.cv.width = w
    if (this.cv.height < h) this.cv.height = h
    const n = Math.min(boxes.length, MAX_BOXES)

    const use = (p: Program | undefined, which: number, dpr: number) => {
      if (!p) return false
      const { at } = p
      gl.useProgram(p.id)
      gl.uniform2f(at.uSize ?? null, vw, vh)
      gl.uniform2f(at.uOff ?? null, view.l, view.t)
      gl.uniform2f(at.uEye ?? null, boxes[0]?.x ?? vw / 2, boxes[0]?.y ?? vh / 2)
      gl.uniform2f(at.uFar ?? null, lens.far[0], lens.far[1])
      gl.uniform2f(at.uNear ?? null, lens.near[0], lens.near[1])
      gl.uniform1f(at.uDeep ?? null, lens.deep)
      gl.uniform1f(at.uDpr ?? null, dpr)
      gl.uniform1f(at.uDark ?? null, f.dark ? 1 : 0)
      gl.uniform1f(at.uShade ?? null, f.dark ? 0.62 : 0.3)
      gl.uniform1i(at.uLayer ?? null, which)
      gl.uniform4f(at.uFade ?? null, ...fades)
      gl.uniform4fv(at.uBox ?? null, boxes.slice(0, MAX_BOXES).flatMap(b => [b.x, b.y, b.w / 2, b.h / 2]))
      gl.uniform1fv(at.uRound ?? null, boxes.slice(0, MAX_BOXES).map(b => b.r))
      gl.uniform1i(at.uBoxes ?? null, n)
      return true
    }

    const grid = this.grid()
    const strips = this.strips()
    if (pic.count) this.fill(grid, pic.sheets, pic.count * SHEET)
    if (pic.strips) this.fill(strips, pic.ribbons, pic.strips * ALONG * 2 * RIBBON)
    // Compiled up front, so the first blurred sheet doesn't hold up a frame
    const spread = this.program('lens', FULL_VERTEX, LENS_FRAGMENT)
    const papers = this.program('sheet', SHEET_VERTEX, SHEET_FRAGMENT)
    const ribbons = pic.strips ? this.program('ribbon', RIBBON_VERTEX, RIBBON_FRAGMENT) : undefined
    const all = (which: number, dpr: number) => {
      if (pic.count && use(papers, which, dpr)) {
        gl.bindVertexArray(grid.vao)
        gl.drawElementsInstanced(gl.TRIANGLES, grid.count, gl.UNSIGNED_SHORT, 0, pic.count)
      }
      if (pic.strips && use(ribbons, which, dpr)) {
        gl.bindVertexArray(strips.vao)
        gl.drawElements(gl.TRIANGLES, pic.strips * (ALONG - 1) * 6, gl.UNSIGNED_SHORT, 0)
      }
    }
    const wipe = (cw: number, ch: number, mask: number) => {
      gl.viewport(0, 0, cw, ch)
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(0, 0, cw, ch)
      gl.clear(mask)
      gl.disable(gl.SCISSOR_TEST)
    }
    /** Draws a layer small and lays it over the picture through the lens */
    const blurred = (which: -1 | 1 | 2, blur: number) => {
      const res = clamp(3.4 / blur, 0.3, 0.8)
      const sw = Math.ceil(vw * res)
      const sh = Math.ceil(vh * res)
      const loose = this.layer(sw, sh)
      gl.bindFramebuffer(gl.FRAMEBUFFER, loose.fbo)
      wipe(sw, sh, gl.COLOR_BUFFER_BIT)
      all(which, res)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, w, h)
      if (!use(spread, which, f.dpr)) return
      const { at } = spread!
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, loose.tex)
      gl.uniform1i(at.uLoose ?? null, 0)
      gl.uniform2f(at.uScale ?? null, sw / loose.w, sh / loose.h)
      gl.uniform2f(at.uTexel ?? null, 1 / loose.w, 1 / loose.h)
      gl.uniform1f(at.uRadius ?? null, blur * res)
      gl.bindVertexArray(grid.vao)
      gl.drawElements(gl.TRIANGLES, grid.count, gl.UNSIGNED_SHORT, 0)
    }

    let [far, near, over] = [false, false, false]
    for (let i = 0; i < pic.count; i++) {
      const z = pic.sheets[i * SHEET + 2]!
      if (z < lens.far[0]) far = true
      if (z > lens.near[0]) near = true
      if (z >= 0) over = true
    }

    gl.clearColor(0, 0, 0, 0)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.disable(gl.DEPTH_TEST)
    wipe(w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    if (far) blurred(-1, lens.far[2])
    if (over || pic.strips) blurred(2, 4.5)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    all(0, f.dpr)
    gl.disable(gl.DEPTH_TEST)
    if (near) blurred(1, lens.near[2])
    gl.bindVertexArray(null)
    f.ctx.drawImage(this.cv, 0, this.cv.height - h, w, h, 0, 0, w, h)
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
