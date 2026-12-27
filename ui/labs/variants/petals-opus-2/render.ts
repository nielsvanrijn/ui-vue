import type { Bed, Frame, Rgb } from './stage'
import { clamp } from './stage'

export const MAX_BEDS = 4
const VEIL_SIZE = 0.75

const HEAD = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uDpr, uDark;
uniform vec4 uView, uFade;
uniform vec4 uBox[${MAX_BEDS}];
uniform float uRound[${MAX_BEDS}];
uniform int uBoxes;
`

const PLACE = `
vec4 place(vec3 p) {
  vec2 c = uSize * .5 + (p.xy - uSize * .5) / (1. - clamp(p.z / 620., -1., .6));
  c = c / uSize * 2. - 1.;
  return vec4(c.x, -c.y, clamp(-p.z / 400., -.99, .99), 1.);
}
vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`

const SURROUND = `
out vec4 color;
vec2 here() { vec2 p = gl_FragCoord.xy / uDpr; return vec2(p.x, uSize.y - p.y); }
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

export const HAIRS = 30
const BENDS = 3

const SEED_VERTEX = `${HEAD}
uniform float uTime, uLayer;
uniform vec3 uPale[${MAX_BEDS}], uBase[${MAX_BEDS}], uDeep[${MAX_BEDS}];
layout(location=0) in vec2 at;
layout(location=1) in vec4 iSpot;
layout(location=2) in vec4 iTurn;
layout(location=3) in vec4 iForm;
layout(location=4) in vec4 iLook;
out vec4 vTint;
out float vSide, vZ, vWide;
${PLACE}
float hash(float n) { return fract(sin(n * 12.9898 + iForm.z * 7.7) * 43758.5453); }
// iForm: how far the parasol is open, unused, seed, flutter. iLook: colour set, light on it, unused, alpha
// at.x holds the strand (0 the stalk, 1 the fruit, then the hairs) and its side, at.y the place along it
vec3 strand(float id, float t) {
  const float STALK = .60, HAIR = .43;
  if (id < .5) return vec3(.012 * sin(t * 3. + iForm.z), 0., t * STALK);
  if (id < 1.5) return vec3(0., 0., t * .17 - .02);
  float i = id - 2.;
  float round_ = (i + .8 * (hash(i) - .5)) / ${HAIRS}. * 6.2832;
  float wide = mix(.09, 1.17 + .2 * (hash(i + 40.) - .5), iForm.x) + iForm.w * .1 * sin(uTime * 9. + i * 1.7 + iForm.z);
  // The hairs bend up towards their tips
  float a = wide * (1.04 - .3 * t * t);
  float len = HAIR * (.86 + .22 * hash(i + 90.)) * (.55 + .45 * iForm.x) * t;
  return vec3(cos(round_) * sin(a) * len, sin(round_) * sin(a) * len, STALK + cos(a) * len);
}
void main() {
  float id = floor((at.x + 1.5) / 4.), side = at.x - id * 4.;
  vec3 p = iSpot.xyz + turn(iTurn, strand(id, at.y) * iSpot.w);
  vec3 q = iSpot.xyz + turn(iTurn, strand(id, at.y + .06) * iSpot.w);
  vec4 c = place(p), d = place(q);
  vec2 along = (d.xy - c.xy) * uSize;
  float l = length(along);
  vec2 across = l > 1e-5 ? vec2(-along.y, along.x) / l : vec2(1., 0.);
  float grain = iSpot.w / 20.;
  float wide = id < .5 ? .42 * grain : id < 1.5 ? 1.15 * grain * sin(3.1416 * clamp(at.y * .9 + .08, 0., 1.)) : .30 * grain * (1. - .45 * at.y);
  float drawn = wide + .75 / uDpr;
  c.xy += across * side * drawn / uSize * 2.;
  gl_Position = c;
  vSide = side * drawn;
  vWide = wide;
  vZ = p.z;

  // Sun from behind the top left: what stands up into it glows, the far side sinks into its own shade
  vec3 n = turn(iTurn, normalize(vec3(strand(id, 1.).xy * 1.6, .55)));
  float sun = .5 + .5 * dot(n, normalize(vec3(-.42, -.80, -.18)));
  sun = mix(sun * sun, 1., iLook.y);
  int set = int(iLook.x);
  vec3 pale = uPale[set], base = uBase[set], deep = uDeep[set];
  vec3 hair = uDark > .5
    ? mix(mix(deep, base, .6) * .74, mix(pale, vec3(1.), .55), sun)
    : mix(mix(deep, base, .38) * .92, mix(base, pale, .4), sun);
  vec3 tint = hair;
  float alpha = mix(.62, uDark > .5 ? .95 : .74, sun) * (1. - .25 * at.y);
  if (id < .5) { tint = mix(hair, base * .7, .5); alpha = .85; }
  else if (id < 1.5) { tint = mix(vec3(.30, .19, .11), vec3(.62, .43, .25), sun * (.5 + .5 * uDark)); alpha = 1.; }
  // Out of focus pieces go to the blurred layers
  float far = smoothstep(-30., -54., iSpot.z), near = smoothstep(42., 70., iSpot.z);
  float share = uLayer == 0. ? 1. - max(far, near) : uLayer < 0. ? far : near;
  if (id > 1.5) alpha *= .35 + .65 * smoothstep(0., .25, iForm.x + .12);
  vTint = vec4(tint, alpha * iLook.w * share * (uLayer == 0. ? 1. : 1.7));
}`

const SEED_FRAGMENT = `${HEAD}${SURROUND}
in vec4 vTint;
in float vSide, vZ, vWide;
void main() {
  float px = 1. / uDpr;
  float cover = clamp((vWide + .5 * px - abs(vSide)) / px, 0., 1.) * min(1., vWide * 2. / px + .12);
  float alpha = cover * vTint.a * shown(here(), vZ);
  if (alpha < .003) discard;
  color = vec4(vTint.rgb * alpha, alpha);
}`

/** Quads for one seed: a stalk, its fruit and the hairs of the parasol */
function seedShape() {
  const spots: number[] = []
  const order: number[] = []
  for (let id = 0; id < HAIRS + 2; id++) {
    const parts = id === 0 ? 2 : id === 1 ? 4 : BENDS
    for (let i = 0; i <= parts; i++) {
      const o = spots.length / 2
      spots.push(id * 4 - 1, i / parts, id * 4 + 1, i / parts)
      if (i < parts) order.push(o, o + 1, o + 2, o + 1, o + 3, o + 2)
    }
  }
  return { spots, order }
}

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
void main() {
  vec4 a = place(iA.xyz), b = place(iB.xyz);
  vec2 pa = (a.xy * .5 + .5) * uSize, pb = (b.xy * .5 + .5) * uSize;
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
  gl_Position = vec4(p / uSize * 2. - 1., mix(a.z, b.z, at.y), 1.);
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

const SHADE_VERTEX = `${HEAD}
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
  vec2 c = p / uSize * 2. - 1.;
  gl_Position = vec4(c.x, -c.y, 0., 1.);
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

const FULL_VERTEX = `#version 300 es
layout(location=0) in vec2 at;
out vec2 vAt;
void main() { vAt = vec2(at.x * .5 + .5, at.y); gl_Position = vec4(at.x, at.y * 2. - 1., 0., 1.); }`

/** A round lens blur of a loose layer */
const LENS_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
uniform sampler2D uLoose;
uniform vec2 uScale, uTexel;
uniform float uRadius;
out vec4 color;
void main() {
  vec4 sum = vec4(0.);
  vec2 q = vAt * uScale;
  float turn = 2.399963;
  for (int i = 0; i < 40; i++) {
    float r = sqrt((float(i) + .5) / 40.);
    float a = float(i) * turn;
    sum += texture(uLoose, clamp(q + vec2(cos(a), sin(a)) * r * uRadius * uTexel, vec2(0.), uScale - uTexel));
  }
  color = sum / 40.;
}`

interface Program { id: WebGLProgram, at: Record<string, WebGLUniformLocation | null> }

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
  readonly seeds = new Batch(16, 256)
  readonly strands = new Batch(12, 256)
  readonly shades = new Batch(12, 128)
  /** Whether anything is far enough from the focus to be blurred */
  far = false
  near = false

  reset() {
    this.seeds.count = this.strands.count = this.shades.count = 0
    this.far = this.near = false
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

interface Mesh { vao: WebGLVertexArrayObject | null, buffer: WebGLBuffer | null, indices: number, room: number }

/** One WebGL context for every instance on the page; each copies its part onto its own 2D canvas */
class Painter {
  readonly cv = document.createElement('canvas')
  readonly gl: WebGL2RenderingContext | null
  users = 0
  private programs = new Map<string, Program | undefined>()
  private meshes = new Map<string, Mesh>()
  private loose?: { w: number, h: number, fbo: WebGLFramebuffer | null, tex: WebGLTexture | null }
  private boxes = new Float32Array(MAX_BEDS * 4)
  private rounds = new Float32Array(MAX_BEDS)
  private inks = [new Float32Array(MAX_BEDS * 3), new Float32Array(MAX_BEDS * 3), new Float32Array(MAX_BEDS * 3)]

  constructor() {
    this.gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true, stencil: false })
  }

  get ok() {
    return !!this.gl && !this.gl.isContextLost()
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
  private mesh(name: string, nu: number, nv: number, parts: number, shape?: { spots: number[], order: number[] }) {
    const found = this.meshes.get(name)
    if (found) return found
    const gl = this.gl!
    const { spots, order } = shape ?? { spots: [], order: [] }
    if (!shape) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) spots.push(i / nu * 2 - 1, j / nv)
    for (let j = 0; j < (shape ? 0 : nv); j++) {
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
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    this.loose = { w, h, fbo, tex }
    return this.loose
  }

  draw(f: Frame, beds: Bed[], pieces: Pieces) {
    const gl = this.gl!
    const dpr = Math.min(f.dpr, 2, Math.sqrt(1_600_000 / (f.w * f.h)))
    const w = Math.ceil(f.w * dpr)
    const h = Math.ceil(f.h * dpr)
    if (this.cv.width < w) this.cv.width = w
    if (this.cv.height < h) this.cv.height = h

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
    const use = (p: Program | undefined, scale = dpr) => {
      if (!p) return false
      const { at } = p
      gl.useProgram(p.id)
      gl.uniform2f(at.uSize ?? null, f.w, f.h)
      gl.uniform1f(at.uDpr ?? null, scale)
      gl.uniform1f(at.uTime ?? null, f.time % 700)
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

    const seed = this.program('seed', SEED_VERTEX, SEED_FRAGMENT)
    const seeds = this.meshes.get('seed') ?? this.mesh('seed', 0, 0, 4, seedShape())
    if (pieces.seeds.count) this.fill(seeds, pieces.seeds)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.clearColor(0, 0, 0, 0)

    // Compiled up front, so the first piece out of focus doesn't hold up a frame
    this.program('lens', FULL_VERTEX, LENS_FRAGMENT)
    const sw = Math.ceil(f.w * VEIL_SIZE)
    const sh = Math.ceil(f.h * VEIL_SIZE)
    /** Draws the pieces out of focus small, then spreads them through a round lens */
    const blurred = (side: -1 | 1, radius: number) => {
      const loose = this.layer(sw, sh)
      gl.bindFramebuffer(gl.FRAMEBUFFER, loose.fbo)
      gl.viewport(0, 0, sw, sh)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.disable(gl.DEPTH_TEST)
      if (use(seed, VEIL_SIZE)) {
        gl.uniform1f(seed!.at.uLayer ?? null, side)
        this.instances(seeds, pieces.seeds.count)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, w, h)
      const lens = this.program('lens', FULL_VERTEX, LENS_FRAGMENT)
      if (!lens) return
      gl.useProgram(lens.id)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, loose.tex)
      gl.uniform1i(lens.at.uLoose ?? null, 0)
      gl.uniform2f(lens.at.uScale ?? null, sw / loose.w, sh / loose.h)
      gl.uniform2f(lens.at.uTexel ?? null, 1 / loose.w, 1 / loose.h)
      gl.uniform1f(lens.at.uRadius ?? null, radius * VEIL_SIZE)
      const quad = this.mesh('full', 1, 1, 0)
      gl.bindVertexArray(quad.vao)
      gl.drawElements(gl.TRIANGLES, quad.indices, gl.UNSIGNED_SHORT, 0)
    }

    gl.viewport(0, 0, w, h)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(0, 0, w, h)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.disable(gl.SCISSOR_TEST)

    if (pieces.far) blurred(-1, 3.2)
    gl.disable(gl.DEPTH_TEST)
    if (pieces.shades.count && use(this.program('shade', SHADE_VERTEX, SHADE_FRAGMENT))) {
      const m = this.mesh('shade', 1, 1, 3)
      this.fill(m, pieces.shades)
      this.instances(m, pieces.shades.count)
    }
    if (pieces.strands.count && use(this.program('strand', STRAND_VERTEX, STRAND_FRAGMENT))) {
      const m = this.mesh('strand', 1, 1, 3)
      this.fill(m, pieces.strands)
      this.instances(m, pieces.strands.count)
    }
    if (pieces.seeds.count && use(seed)) {
      gl.uniform1f(seed!.at.uLayer ?? null, 0)
      this.instances(seeds, pieces.seeds.count)
    }
    if (pieces.near) blurred(1, 5)
    gl.bindVertexArray(null)
    f.ctx.drawImage(this.cv, 0, this.cv.height - h, w, h, 0, 0, w / dpr, h / dpr)
  }

  leave() {
    this.users--
    if (!this.users) this.cv.width = this.cv.height = 1
  }
}

let painter: Painter | undefined
export function sharedPainter() {
  if (!painter || (!painter.ok && !painter.users)) painter = new Painter()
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
