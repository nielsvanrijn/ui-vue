import type { Mist } from './mist'

export type Rgb = [number, number, number]

/** Middle, half size and corner radius of what a bubble is blown from, in the same px as the bubble */
export interface Outline { x: number, y: number, hw: number, hh: number, r: number }

/** One bubble on the canvas, in px with y down */
export interface Bubble {
  x: number
  y: number
  /** Half its width and height; wider than high makes a pill */
  hw: number
  hh: number
  /** Rounds the straight part of a pill, 0–1 */
  bulge: number
  /** Surface waves: size and direction of an oval and of a three-sided one */
  oval: number
  ovalAt: number
  tri: number
  triAt: number
  /** Stem to an edge while it is blown: distance to the edge (negative once the middle is still behind it), waist, foot, and the edge's owner */
  stem: { far: number, waist: number, foot: number, from: Outline } | undefined
  /** A finger in the film: place from the centre, depth and radius */
  dent: [number, number, number, number]
  /** Opening in the film: its middle on the unit ball, and its angle from there, 0–π */
  hole: [number, number, number, number]
  /** Raggedness of the opening's edge, 0–1 */
  torn: number
  /** Mean thickness in nm, and how far the top has drained, 0–1 */
  thick: number
  drain: number
  /** Time of the swirl in the film */
  flow: number
  seed: number
  /** Strength of the film, and its opacity */
  power: number
  alpha: number
  tint: Rgb | undefined
}

export const bubble = (over: Partial<Bubble> = {}): Bubble => ({
  x: 0, y: 0, hw: 20, hh: 20, bulge: 0, oval: 0, ovalAt: 0, tri: 0, triAt: 0, stem: undefined,
  dent: [0, 0, 0, 1], hole: [0, 0, 1, 0], torn: 1, thick: 470, drain: 0, flow: 0, seed: 0, power: 1, alpha: 1, tint: undefined,
  ...over,
})

/** Side of the block of noise, after which it repeats: many times what one bubble shows */
const SIDE = 32

function noise() {
  const block = new Uint8Array(SIDE ** 3)
  const part = (v: number) => v - Math.floor(v)
  for (let i = 0; i < block.length; i++) {
    const at = [i % SIDE, Math.floor(i / SIDE) % SIDE, Math.floor(i / SIDE / SIDE)].map(v => v < SIDE / 2 ? v : v - SIDE)
    let x = part(at[0]! * 0.1031)
    let y = part(at[1]! * 0.103)
    let z = part(at[2]! * 0.0973)
    const mixed = x * (y + 33.33) + y * (x + 33.33) + z * (z + 33.33)
    x += mixed
    y += mixed
    z += mixed
    block[i] = Math.round(part((x + y) * z) * 255)
  }
  return block
}

const BODY_VERTEX = `#version 300 es
uniform vec2 uView, uAt, uReach;
out vec2 p;
void main() {
  p = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * uReach;
  vec2 c = (uAt + p) / uView * 2. - 1.;
  gl_Position = vec4(c.x, -c.y, 0., 1.);
}`

const BODY_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler3D;
in vec2 p;
out vec4 color;
uniform sampler3D uNoise;
uniform vec4 uBody, uWave, uStem, uFrom, uDent, uHole, uFilm, uTint;
uniform vec3 uLook;
uniform float uDark, uRound;

// How hard a finger presses here
float poke = 0.;

// Smooth noise from a small tiling block of random numbers
float noise(vec3 q) {
  vec3 i = floor(q), f = q - i;
  f = f * f * (3. - 2. * f);
  return texture(uNoise, (i + f + .5) / ${SIDE}.).r;
}

// Light left over by the two faces of the film, averaged over what each cone of the eye sees
vec3 interference(float path) {
  vec3 wave = vec3(608., 545., 458.);
  vec3 blur = 3.14159 * path * vec3(30., 28., 24.) / (wave * wave);
  return .5 - .5 * exp(-2. * blur * blur) * cos(6.28319 * path / wave);
}

// Thin at the top, thicker below, stirred in slow bands
float thickness(vec3 q) {
  float t = uFilm.z, s = uFilm.w;
  if (uBody.x > uBody.y * 1.2) q.x *= .5;
  vec3 a = q * vec3(1.1, 1.5, 1.1) + vec3(s, t * .11, t * .07);
  float w = noise(a) - .5;
  float v = noise(a * 1.9 + vec3(w * 2.2, 7.3, -t * .09)) - .5;
  float band = noise(vec3(q.x * .9 + w * 2.6 + s, q.y * 2.6 + v * 1.9 - t * .06, q.z * .9 + t * .05)) - .5;
  float fall = smoothstep(-1.25, 1.35, q.y);
  float d = uFilm.x * (.42 + .95 * fall + (.85 * band + .3 * v) * (.35 + .65 * fall));
  d *= 1. - .62 * poke;
  float line = mix(-1.6, 1.7, uFilm.y);
  return max(d, 0.) * smoothstep(line - .55, line + .75, q.y + w * .5);
}

vec3 film(vec3 q, float nz) {
  float inside = sqrt(1. - (1. - nz * nz) / 1.769);
  vec3 c = interference(2.66 * thickness(q) * inside);
  if (uDark > .5) c = pow(c, vec3(.72));
  if (uTint.a > 0.) {
    float l = dot(c, vec3(.3, .5, .2));
    c = mix(c, uTint.rgb * (.35 + 1.1 * l), uTint.a);
  }
  return c;
}

float sky(vec3 r) {
  return .3 + .7 * smoothstep(-.5, .95, -r.y) + .22 * smoothstep(.55, 1., r.y);
}

// A tall window, seen in the direction r
float window(vec3 r, float size) {
  const vec3 w = vec3(-.6799, -.6999, .2187), a = vec3(.3062, 0., .9520), b = vec3(-.6663, .7142, .2143);
  float k = dot(r, w);
  if (k <= .05) return 0.;
  vec2 q = abs(vec2(dot(r, a), dot(r, b)) / k / size) - vec2(.27, .33);
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .1;
  return 1. - smoothstep(-.09, .07, d);
}

void main() {
  float hw = uBody.x, hh = uBody.y, straight = max(hw - hh, 0.);
  vec2 u = p / hh;
  if (straight > .5) {
    float e = abs(p.x) - straight;
    float k = uBody.z * straight;
    float out_ = max(e, 0.) / hh;
    if (k > .5) {
      float none = k * log(1. + exp(-straight / k));
      out_ = (k * log(1. + exp(e / k)) - none) / (k * log(1. + exp(hh / k)) - none);
    }
    u.x = sign(p.x) * out_;
  }
  float th = atan(u.y, u.x);
  u /= 1. + uWave.x * cos(2. * (th - uWave.y)) + uWave.z * cos(3. * (th - uWave.w));
  float t = length(u);
  float cover;
  vec2 n = u;

  if (uStem.w > 0.) {
    // Under the ball a tube flares onto the edge
    float along = p.y, side = p.x;
    float up = uStem.x - along;
    float flare = uStem.z * .55;
    float grow = (uStem.z - uStem.y) * exp(-max(up, 0.) / flare);
    float open = uStem.y + grow, slope = grow / flare;
    float tube = (abs(side) - open) / sqrt(1. + slope * slope);
    tube = max(tube, -along);
    float ball = (t - 1.) * hh;
    float k = 1.5 + uStem.y;
    float h = clamp(.5 + .5 * (tube - ball) / k, 0., 1.);
    float d = mix(tube, ball, h) - k * h * (1. - h);
    float x = clamp(side / open, -1., 1.);
    vec2 nt = vec2(x, -slope) / sqrt(1. + slope * slope);
    n = mix(nt, u, h);
    float to = mix(length(n), 1., smoothstep(-min(k, open) * .7, 0., d));
    n *= to / max(length(n), 1e-3);
    t = to;
    // It ends on the outline of what it is blown from, which may curve away from under it
    if (up < 0.) d = max(d, max(abs(side) - open, p.y - uFrom.y));
    vec2 g = abs(p - uFrom.xy) - uFrom.zw + uRound;
    float off = length(max(g, 0.)) + min(max(g.x, g.y), 0.) - uRound;
    cover = clamp(.5 - d / uLook.z, 0., 1.) * clamp(off / uLook.z + .5, 0., 1.);
  }
  else cover = clamp((1. - t) / max(fwidth(t), 1e-4) + .5, 0., 1.);
  if (cover <= 0.) discard;
  n *= min(1., .9995 / max(length(n), 1e-4));
  if (uDent.z != 0.) {
    vec2 q = (p - uDent.xy) / uDent.w;
    // The film is squeezed thin under it, which shows as rings of colour
    poke = uDent.z * exp(-dot(q, q) * .7);
    n -= q * uDent.z * .9 * exp(-dot(q, q)) * (1. - t * t * t * t);
  }

  float nz = sqrt(max(1. - dot(n, n), 0.));

  vec3 front = vec3(p / hh, nz), back = vec3(p / hh, -nz);
  float f1 = 1., f2 = 1., lip = 0.;
  if (uHole.w > 0.) {
    vec3 ball = vec3(p.x / hw, p.y / hh, nz);
    float rag = (noise(front * 7. + uFilm.w) - .5) * uLook.x * .22;
    float a1 = acos(clamp(dot(normalize(ball), uHole.xyz), -1., 1.)) + rag - uHole.w;
    float a2 = acos(clamp(dot(normalize(ball * vec3(1., 1., -1.)), uHole.xyz), -1., 1.)) + rag - uHole.w;
    float soft = 1.4 * uLook.z / hh + .02;
    f1 = smoothstep(-soft, soft, a1);
    f2 = smoothstep(-soft, soft, a2);
    float wide = .035 + 1.4 / hh;
    lip = f1 * exp(-a1 * a1 / (wide * wide)) + .5 * f2 * exp(-a2 * a2 / (wide * wide));
  }

  float graze = 1. - nz;
  float mirror = .08 + .25 * graze + .75 * graze * graze * graze + .2 * max(poke, 0.);
  vec3 r1 = vec3(2. * nz * n, 2. * nz * nz - 1.);
  vec3 r2 = vec3(-r1.xy, r1.z);
  vec3 c1 = film(front, nz) * f1, c2 = film(back, nz) * f2;
  float s1 = sky(r1), s2 = sky(r2);
  // Film drained this far mirrors nothing: it only shows as a hairline at the rim
  vec3 shine = (c1 * s1 + .62 * c2 * s2) * mirror;
  float rest = (f1 + .62 * f2) / 1.62;
  float w1 = window(r1, 1.) * f1, w2 = window(r2, .62) * f2;
  vec3 lamp = w1 * mix(vec3(.62), c1 * 1.25, .42) + w2 * .42 * mix(vec3(.5), c2 * 1.3, .6);
  // A hairline that also holds up on the smallest bubbles
  float edge = (.75 * pow(graze, 5.) + .5 * smoothstep(3. * uLook.z + .7, 0., (1. - t) * hh)) * .5 * (f1 + f2);

  float power = uLook.y;
  vec3 light;
  float a;
  if (uDark > .5) {
    light = shine * 1.25 + lamp * .95 + edge * vec3(.2, .23, .27) + lip * vec3(.5, .54, .6);
    a = clamp(max(light.r, max(light.g, light.b)) * .75, 0., 1.);
  }
  else {
    // On a light page the film takes light away: its colours lie over the page as a stain
    vec3 stain = (c1 * s1 + .62 * c2 * s2) / 1.62;
    float level = max(stain.r, max(stain.g, stain.b));
    vec3 hue = stain / max(level, .05);
    hue = mix(vec3(dot(hue, vec3(.3, .55, .15))), hue, 1.35);
    a = clamp(mirror * (.2 * rest + 1.4 * level) * .9 + edge * .45 + lip * .45, 0., 1.);
    light = clamp(hue * mix(.86, .62, graze), 0., 1.);
    light = mix(light, vec3(.36, .42, .52), clamp(lip * .5 + edge * .55, 0., .8)) * a;
    float l = w1 * .55 + w2 * .3;
    light = light * (1. - l) + l;
    a = a * (1. - l) + l;
  }
  color = vec4(light * power, min(1., a * power)) * cover * uBody.w;
}`

const DROP_VERTEX = `#version 300 es
layout(location = 0) in vec4 drop;
uniform vec2 uView;
uniform float uDpr;
out float a;
out float size;
void main() {
  size = drop.z * uDpr * 2.;
  a = drop.w * min(1., size * size / 5.);
  size = max(size, 2.2);
  gl_PointSize = size + 1.5;
  vec2 c = drop.xy / uView * 2. - 1.;
  gl_Position = vec4(c.x, -c.y, 0., 1.);
}`

const DROP_FRAGMENT = `#version 300 es
precision highp float;
in float a;
in float size;
uniform vec3 uInk;
uniform float uDark;
out vec4 color;
void main() {
  vec2 q = (gl_PointCoord * 2. - 1.) * (size + 1.5) / size;
  float d = length(q);
  float body = smoothstep(1.25, .45, d);
  float glint = smoothstep(.75, 0., length(q + vec2(.25, .3)));
  float k = body * a;
  color = uDark > .5 ? vec4(uInk * k * (.6 + .6 * glint), k * .5) : vec4(uInk * (1. - glint * .25), 1.) * k;
}`

interface Program { id: WebGLProgram, at: Record<string, WebGLUniformLocation | null> }

export interface Picture {
  ctx: CanvasRenderingContext2D
  /** Size in layout px, and canvas px per layout px */
  w: number
  h: number
  dpr: number
  dark: boolean
}

/** One WebGL context for every instance on the page; each copies its part onto its own 2D canvas */
class Painter {
  readonly cv = document.createElement('canvas')
  private gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false })
  private programs = new Map<string, Program>()
  private drops: { vao: WebGLVertexArrayObject, buffer: WebGLBuffer, room: number } | undefined
  /** Whether the noise is there */
  private stirred = false
  users = 0

  get lost() {
    return !!this.gl?.isContextLost()
  }

  get ok() {
    return !!this.gl && !this.lost
  }

  private use(vertex: string, fragment: string) {
    const gl = this.gl!
    let made = this.programs.get(fragment)
    if (!made) {
      const id = gl.createProgram()!
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
        const shader = gl.createShader(type)!
        gl.shaderSource(shader, source)
        gl.compileShader(shader)
        gl.attachShader(id, shader)
      }
      gl.linkProgram(id)
      made = { id, at: {} }
      if (gl.getProgramParameter(id, gl.LINK_STATUS)) {
        const n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) as number
        for (let i = 0; i < n; i++) {
          const { name } = gl.getActiveUniform(id, i)!
          made.at[name] = gl.getUniformLocation(id, name)
        }
      }
      this.programs.set(fragment, made)
    }
    gl.useProgram(made.id)
    if (!this.stirred) {
      this.stirred = true
      gl.bindTexture(gl.TEXTURE_3D, gl.createTexture())
      gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R8, SIDE, SIDE, SIDE)
      gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, SIDE, SIDE, SIDE, gl.RED, gl.UNSIGNED_BYTE, noise())
      for (const way of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, way, gl.LINEAR)
    }
    return made.at
  }

  draw(pic: Picture, bubbles: Iterable<Bubble>, mist?: Mist) {
    const { ctx, w, h, dpr, dark } = pic
    if (!this.ok) return plain(pic, bubbles, mist)
    const gl = this.gl!
    const cw = ctx.canvas.width
    const ch = ctx.canvas.height
    // The shared canvas only grows, so instances don't reallocate it in turn
    if (this.cv.width < cw) this.cv.width = cw
    if (this.cv.height < ch) this.cv.height = ch
    gl.viewport(0, 0, cw, ch)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(0, 0, cw, ch)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

    const at = this.use(BODY_VERTEX, BODY_FRAGMENT)
    const set = (name: string) => at[name] ?? null
    gl.uniform2f(set('uView'), w, h)
    gl.uniform1f(set('uDark'), dark ? 1 : 0)
    for (const b of bubbles) {
      if (b.alpha <= 0 || b.hh < 0.5 || b.hole[3] >= Math.PI) continue
      const extra = 1.03 + Math.abs(b.oval) + Math.abs(b.tri)
      const far = b.stem ? Math.max(b.stem.far + b.stem.foot, b.stem.foot) + 2 : 0
      gl.uniform2f(set('uAt'), b.x, b.y)
      gl.uniform2f(set('uReach'), Math.max(b.hw * extra + 2, far), Math.max(b.hh * extra + 2, far))
      gl.uniform4f(set('uBody'), b.hw, b.hh, b.bulge, b.alpha)
      gl.uniform4f(set('uWave'), b.oval, b.ovalAt, b.tri, b.triAt)
      gl.uniform4f(set('uStem'), b.stem?.far ?? 1, b.stem?.waist ?? 0, b.stem?.foot ?? 0, b.stem ? 1 : 0)
      if (b.stem) {
        const { x, y, hw, hh, r } = b.stem.from
        gl.uniform4f(set('uFrom'), x - b.x, y - b.y, hw, hh)
        gl.uniform1f(set('uRound'), r)
      }
      gl.uniform4f(set('uDent'), ...b.dent)
      gl.uniform4f(set('uHole'), ...b.hole)
      gl.uniform4f(set('uFilm'), b.thick, b.drain, b.flow, b.seed)
      gl.uniform4f(set('uTint'), ...(b.tint ?? [0, 0, 0]), b.tint ? 0.72 : 0)
      gl.uniform3f(set('uLook'), b.torn, b.power, 1 / dpr)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    if (mist?.count) {
      const look = this.use(DROP_VERTEX, DROP_FRAGMENT)
      gl.uniform2f(look.uView ?? null, w, h)
      gl.uniform1f(look.uDpr ?? null, dpr)
      gl.uniform1f(look.uDark ?? null, dark ? 1 : 0)
      gl.uniform3f(look.uInk ?? null, ...inkOf(dark))
      if (!this.drops) {
        const vao = gl.createVertexArray()!
        const buffer = gl.createBuffer()!
        gl.bindVertexArray(vao)
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        gl.enableVertexAttribArray(0)
        gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0)
        this.drops = { vao, buffer, room: 0 }
      }
      gl.bindVertexArray(this.drops.vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.drops.buffer)
      if (this.drops.room < mist.shown.length) {
        this.drops.room = mist.shown.length
        gl.bufferData(gl.ARRAY_BUFFER, mist.shown.byteLength, gl.DYNAMIC_DRAW)
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, mist.shown, 0, mist.count * 4)
      gl.drawArrays(gl.POINTS, 0, mist.count)
      gl.bindVertexArray(null)
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, cw, ch)
    ctx.drawImage(this.cv, 0, this.cv.height - ch, cw, ch, 0, 0, cw, ch)
  }

  leave() {
    this.users--
    if (!this.users) this.cv.width = this.cv.height = 1
  }
}

let painter: Painter | undefined

export function joinPainter() {
  if (!painter || (!painter.ok && !painter.users) || painter.lost) painter = new Painter()
  painter.users++
  return painter
}
export type { Painter }

const inkOf = (dark: boolean): Rgb => dark ? [0.86, 0.92, 1] : [0.5, 0.56, 0.68]

/** Without WebGL2: a clear ball with a coloured rim and a glint */
function plain({ ctx, w, h, dpr, dark }: Picture, bubbles: Iterable<Bubble>, mist?: Mist) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  for (const b of bubbles) {
    const left = 1 - b.hole[3] / Math.PI
    if (b.alpha <= 0 || left <= 0 || b.hh < 1) continue
    ctx.save()
    ctx.translate(b.x, b.y)
    if (b.stem) {
      ctx.beginPath()
      ctx.rect(-1000, -1000, 2000, 1000 + b.stem.far)
      ctx.clip()
    }
    ctx.beginPath()
    ctx.roundRect(-b.hw, -b.hh, b.hw * 2, b.hh * 2, b.hh)
    ctx.clip()
    const rim = ctx.createLinearGradient(-b.hw * 0.6, -b.hh, b.hw * 0.6, b.hh)
    const hues = b.tint ? [0.75, 1, 0.8, 1].map(k => b.tint!.map(v => v * 255 * k)) : [[214, 180, 96], [206, 92, 168], [84, 150, 214], [84, 190, 150]]
    hues.forEach((c, i) => rim.addColorStop(i / 3, `rgb(${c.join(' ')} / ${dark ? 0.75 : 0.6})`))
    ctx.strokeStyle = rim
    for (const [width, alpha] of [[b.hh * 0.5, 0.1], [b.hh * 0.24, 0.2], [2, 0.8]] as const) {
      ctx.lineWidth = width
      ctx.globalAlpha = b.alpha * left * alpha
      ctx.beginPath()
      ctx.roundRect(-b.hw, -b.hh, b.hw * 2, b.hh * 2, b.hh)
      ctx.stroke()
    }
    ctx.globalAlpha = b.alpha * left * 0.7
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.ellipse(-b.hw + b.hh * 0.62, -b.hh * 0.45, b.hh * 0.17, b.hh * 0.1, -0.7, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  if (!mist) return
  ctx.fillStyle = `rgb(${inkOf(dark).map(v => v * 255).join(' ')})`
  for (let i = 0; i < mist.count * 4; i += 4) {
    ctx.globalAlpha = Math.min(1, mist.shown[i + 3]!)
    ctx.beginPath()
    ctx.arc(mist.shown[i]!, mist.shown[i + 1]!, mist.shown[i + 2]!, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}
