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

const PETAL_VERTEX = `${HEAD}
layout(location=0) in vec2 at;
layout(location=1) in vec4 iSpot;
layout(location=2) in vec4 iTurn;
layout(location=3) in vec4 iForm;
layout(location=4) in vec4 iLook;
out vec3 vNormal, vSpot;
centroid out vec2 vAt;
flat out vec4 vLook;
flat out float vSeed;
${PLACE}
// iForm: curl, cup, width, seed. iLook: colour set, kind (1 leaf, 2 petal) plus depth of tone, bareness of the base, alpha
vec3 surface(float u, float v) {
  bool leaf = iLook.y < 1.5;
  float w = leaf ? pow(sin(3.1416 * pow(v, .74)), .8) : pow(v, .52) * (1. - .34 * pow(v, 5.));
  float x = u * iForm.z * w;
  float a = abs(u);
  float y = leaf ? v : v * (1. - .24 * pow(a, 2.2) * v);
  float c = iForm.x + (iForm.x < 0. ? -.001 : .001);
  vec3 p = vec3(x, sin(c * y) / c, (1. - cos(c * y)) / c);
  float wave = leaf ? .025 * sin(v * 19. + iForm.w) * a : .045 * sin(u * 4. + iForm.w) * v * v * a + .03 * sin(v * 6. + u * 2. + iForm.w * 2.) * a;
  // A rose petal rolls its rim back
  if (!leaf) wave -= .16 * clamp(1.5 - iForm.x, 0., 1.) * smoothstep(.62, 1., v) * (.6 + .4 * a);
  p += vec3(0., -sin(c * y), cos(c * y)) * (iForm.y * x * x + wave);
  p.y -= .5;
  return p;
}
void main() {
  float e = .02, u = at.x, v = max(at.y, .001);
  vec3 p = surface(u, v);
  vec3 du = surface(u + e, v) - surface(u - e, v);
  vec3 dv = surface(u, v + e) - surface(u, max(v - e, .001));
  vNormal = turn(iTurn, normalize(cross(du, dv) + vec3(0., 0., 1e-5)));
  vSpot = iSpot.xyz + turn(iTurn, p * iSpot.w);
  vAt = vec2(u, v);
  vLook = iLook;
  vSeed = iForm.w;
  gl_Position = place(vSpot);
}`

const PETAL_FRAGMENT = `${HEAD}${SURROUND}
in vec3 vNormal, vSpot;
centroid in vec2 vAt;
flat in vec4 vLook;
flat in float vSeed;
uniform vec3 uPale[${MAX_BEDS}], uBase[${MAX_BEDS}], uDeep[${MAX_BEDS}];
uniform float uLayer;
void main() {
  // Pieces well in front of or behind the focus go to the blurred layers, with a soft hand-over
  float far = smoothstep(-34., -58., vSpot.z), near = smoothstep(46., 78., vSpot.z);
  float share = uLayer == 0. ? 1. - max(far, near) : uLayer < 0. ? far : near;
  float alpha = shown(here(), vSpot.z) * vLook.w * share;
  if (alpha < .004) discard;
  int set = int(vLook.x);
  bool leaf = vLook.y < 1.5;
  float tone = leaf ? 0. : fract(vLook.y);
  vec3 pale = uPale[set], base = uBase[set], deep = uDeep[set];
  vec3 n = normalize(vNormal);
  float outer = step(n.z, 0.);
  n *= 1. - 2. * outer;
  float a = abs(vAt.x), v = vAt.y;

  // Veins fan out from the base and fade where they would be finer than a pixel
  float f = leaf ? v * 9. - a * 3.6 : vAt.x * (5.5 + sin(vSeed) * .6) + sin(v * 5. + vSeed) * .12;
  float fine = fwidth(f);
  float vein = smoothstep(.34, .5, abs(fract(f) - .5)) * smoothstep(.55, .18, fine);
  float mid = exp(-a * (leaf ? 16. : 9.)) * (leaf ? 1. : smoothstep(.9, .1, v) * .6);
  vein = max(vein * smoothstep(1., .35, v) * (leaf ? .5 : .75), mid);

  vec3 albedo, through;
  if (leaf) {
    vec3 young = mix(vec3(.24, .36, .17), vec3(.40, .52, .22), .5 + .5 * sin(vSeed * 3.));
    young = mix(young, vec3(.52, .28, .20), .55 * smoothstep(.4, 1., sin(vSeed * 7.)) + .3 * smoothstep(.75, 1., a));
    albedo = mix(young, young * 1.35, vein * .6) * (1. - .12 * outer);
    through = vec3(.62, .66, .20);
  }
  else {
    float heart = smoothstep(.62, .0, v);
    albedo = mix(pale, base, clamp(.30 + .5 * heart + .75 * tone - .22 * smoothstep(.7, 1., v) - .16 * outer + .08 * sin(vSeed * 5.), 0., 1.));
    albedo = mix(albedo, deep, heart * heart * mix(.45, .15, vLook.z) + vein * .08 + tone * .3);
    through = mix(base, deep, .25 + .3 * vein + .3 * heart * (1. - vLook.z * .7));
    through *= 1. + .2 * uDark;
  }
  float key = max((dot(n, KEY) + .3) / 1.3, 0.);
  float sky = .5 - .5 * n.y;
  float back = pow(max(dot(-n, SUN), 0.), 1.5);
  float thin = leaf ? .5 : mix(.62, 1., smoothstep(.0, .75, v)) * (1. - .3 * vein);
  float deepIn = leaf ? 1. : mix(smoothstep(.0, .95, v), 1., vLook.z);
  vec3 cool = mix(vec3(.80, .82, .95), vec3(.92, .94, 1.04), 1. - uDark);
  vec3 lit = albedo * (cool * (mix(.46, .32, uDark) + .32 * sky) + vec3(1.06, 1., .93) * key * mix(leaf ? .52 : .40, .62, uDark)) * mix(vec3(1.), deepIn * vec3(1.) + (1. - deepIn) * vec3(.60, .36, .42), leaf ? .6 : .9);
  lit += through * (back * .4 + mix(.10, .05, uDark)) * thin * mix(.55, 1., deepIn);
  // A satin sheen, brightest where the surface turns away
  float rim = pow(1. - n.z, 3.);
  float gloss = pow(max(dot(n, normalize(KEY + vec3(0., 0., 1.))), 0.), leaf ? 26. : 14.);
  lit += mix(pale, vec3(1.), .5) * (rim * (.10 + .20 * sky) + gloss * (leaf ? .22 : mix(.03, .10, uDark))) * deepIn;
  // The cut edge catches the light, which gives the petal its thickness
  float lip = max(smoothstep(1. - 2.2 * fwidth(vAt.x) , 1., a), smoothstep(1. - 2.2 * fwidth(v), 1., v));
  lit = mix(lit, lit * .84 + .16 * (outer > .5 ? through : vec3(1.)), lip * (leaf ? .3 : .75));
  // Distance greys what is far away a little
  lit = mix(lit, mix(base, vec3(uDark > .5 ? .12 : .95), .55), .3 * smoothstep(0., -90., vSpot.z));
  color = vec4(clamp(lit, 0., 1.) * tucked(here(), vSpot.z) * alpha, alpha);
}`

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
  readonly petals = new Batch(16, 256)
  readonly strands = new Batch(12, 256)
  readonly shades = new Batch(12, 128)
  /** Whether anything is far enough from the focus to be blurred */
  far = false
  near = false

  reset() {
    this.petals.count = this.strands.count = this.shades.count = 0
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

    const petal = this.program('petal', PETAL_VERTEX, PETAL_FRAGMENT)
    const petals = this.mesh('petal', 10, 10, 4)
    if (pieces.petals.count) this.fill(petals, pieces.petals)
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
      if (use(petal, VEIL_SIZE)) {
        gl.uniform1f(petal!.at.uLayer ?? null, side)
        this.instances(petals, pieces.petals.count)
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
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    if (pieces.petals.count && use(petal)) {
      gl.uniform1f(petal!.at.uLayer ?? null, 0)
      this.instances(petals, pieces.petals.count)
    }
    if (pieces.strands.count && use(this.program('strand', STRAND_VERTEX, STRAND_FRAGMENT))) {
      gl.depthMask(false)
      const m = this.mesh('strand', 1, 1, 3)
      this.fill(m, pieces.strands)
      this.instances(m, pieces.strands.count)
      gl.depthMask(true)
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
