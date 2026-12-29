import type { Bead } from './bead'
import type { Metal, Rgb } from './liquids'

/** Lines of text and icons the surface keeps readable */
export const LINES = 4

const VERTEX = `#version 300 es
uniform vec2 uView, uMid;
out vec2 at;
void main() {
  vec2 uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.;
  at = uv * uView - uMid;
  gl_Position = vec4(uv.x * 2. - 1., 1. - uv.y * 2., 0., 1.);
}`

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 at;
out vec4 color;
uniform sampler2D uBead, uKept;
uniform vec3 uBox, uHigh, uLow, uPage;
uniform vec4 uGrid, uText[${LINES}];
/** Oil film, brightness of the middle, range of light behind the text */
uniform vec4 uLook;
/** Time of the drift, seed, change of light */
uniform vec3 uTime;
uniform float uPx, uShade;
/** How far the lamps have turned, over and round, and the lights and darks of the liquid */
uniform vec4 uTurn;
uniform vec3 uDeep, uMiddle, uLamp;
/** 0 reads the grid, 1 stores what it reads for a bead at rest, 2 reads that back */
uniform int uMode;

const vec3 LUMA = vec3(.2126, .7152, .0722);

vec4 weight(float t) {
  float s = 1. - t;
  return vec4(s * s * s, 3. * t * t * t - 6. * t * t + 4., 3. * s * s * s - 6. * s * s + 4., t * t * t) / 6.;
}
vec4 slope(float t) {
  float s = 1. - t;
  return vec4(-s * s, 3. * t * t - 4. * t, -3. * s * s + 4. * s, t * t) / 2.;
}

/** Smooth reading of the grid: both values, and how they change per px across and down */
void read(vec2 p, out vec2 v, out vec2 dx, out vec2 dy) {
  vec2 g = p / uGrid.z + uGrid.xy * .5 - .5;
  ivec2 size = ivec2(uGrid.xy), i = ivec2(floor(g));
  vec2 f = g - vec2(i);
  vec4 wx = weight(f.x), wy = weight(f.y), sx = slope(f.x), sy = slope(f.y);
  v = dx = dy = vec2(0.);
  for (int y = 0; y < 4; y++) {
    vec2 row = vec2(0.), lean = vec2(0.);
    for (int x = 0; x < 4; x++) {
      vec2 s = texelFetch(uBead, clamp(i + ivec2(x, y) - 1, ivec2(0), size - 1), 0).rg;
      row += s * wx[x];
      lean += s * sx[x];
    }
    v += row * wy[y];
    dx += lean * wy[y];
    dy += row * sy[y];
  }
  dx /= uGrid.z;
  dy /= uGrid.z;
}

/** Distance to the outline, positive inside, and the way out */
float edge(vec2 p, out vec2 way) {
  vec2 q = abs(p) - uBox.xy + uBox.z, s = vec2(p.x < 0. ? -1. : 1., p.y < 0. ? -1. : 1.);
  vec2 o = max(q, 0.);
  float l = length(o);
  way = s * (l > 0. ? o / l : q.x > q.y ? vec2(1., 0.) : vec2(0., 1.));
  return uBox.z - l - min(max(q.x, q.y), 0.);
}

/** Swell of the liquid at rest: long, low and slow */
vec2 swell(vec2 p) {
  float t = uTime.x, s = uTime.y;
  vec2 a = vec2(.031, .017), b = vec2(-.019, .038), c = vec2(.052, -.026);
  return a * cos(dot(a, p) + t * .43 + s) * 2. + b * cos(dot(b, p) - t * .37 + s * 1.7) * 1.6 + c * cos(dot(c, p) + t * .53 + s * 2.3) * .7;
}

float box(vec2 q, vec2 mid, vec2 size, float soft) {
  vec2 d = abs(q - mid) - size;
  float e = length(max(d, 0.)) + min(max(d.x, d.y), 0.);
  return 1. - smoothstep(-soft, soft, e);
}

/** The room round the bead, seen in direction r (y up, z to the viewer): a dark floor, a bright horizon, lamps */
vec3 room(vec3 r) {
  r = vec3(r.x, r.y * uTurn.x + r.z * uTurn.y, r.z * uTurn.x - r.y * uTurn.y);
  r = vec3(r.x * uTurn.z + r.z * uTurn.w, r.y, r.z * uTurn.z - r.x * uTurn.w);
  float up = asin(clamp(r.y, -1., 1.));

  // Walls: near black above the horizon, a little lighter towards the ceiling; the floor lights up close by
  float wall = mix(.012, .1, smoothstep(.15, 1.5, up));
  float glow = exp(-max(up, 0.) / .085) * smoothstep(-1., 1.2, r.z / max(length(r.xz), .01));
  float ground = .008 + .34 * smoothstep(-.5, -1.45, up);
  vec3 c0 = mix(uDeep * ground, uMiddle * (wall + glow), smoothstep(-.03, .03, up));

  // A wide lamp overhead that falls off towards the viewer, and a narrow one to the side
  vec2 q = r.xy * sqrt(2. / max(1. + r.z, 1e-5));
  float lamp = box(q, vec2(-.08, .81), vec2(.98, .56), .045) * mix(.4, 1.15, smoothstep(.4, 1.15, q.y + .14 * q.x));
  float strip = box(q, vec2(1.5, .35), vec2(.09, .5), .035) * .85;
  c0 += uLamp * (lamp + strip);
  return c0;
}

/** Light an oil film sends back for the way it takes through it */
vec3 film(float way) {
  return .5 - .5 * cos(6.28319 * way / vec3(.63, .53, .45));
}

/** Which way the surface faces */
vec3 facing(vec2 p, vec2 v, vec2 dx, vec2 dy, vec2 lean) {
  vec2 way;
  float d = max(edge(p, way) + v.y * .8, .02);
  float rim = uGrid.w;
  float near = max(1. - d / rim, 0.);
  float ease = d < rim ? d - d * d / (2. * rim) : rim * .5;
  float u = max(v.x * ease, 1e-4);
  vec2 g = vec2(dx.x, dy.x) * ease - v.x * near * way;
  g *= uShade / (2. * sqrt(u));
  g += (vec2(dx.y, dy.y) + lean) * (1. - near * near);
  return normalize(vec3(-g.x, g.y, 1.));
}

vec3 metal(vec2 p, vec3 n, float thick) {
  // The lamps hang close by, so every part of the bead sees them from another side
  vec3 r = normalize(vec3(2. * n.z * n.xy, 2. * n.z * n.z - 1.) + vec3(p.x, -p.y, 0.) / 420.);
  vec3 seen = room(r);
  // The steep rim mirrors the page it lies on, darker where the bead touches it
  float down = smoothstep(-.3, -.95, r.z);
  seen = mix(seen, uPage * mix(uLow, vec3(.6), .2) * .28, down * .85);
  float graze = pow(1. - n.z, 5.);
  seen = mix(seen, vec3(dot(seen, LUMA)), graze * .5);
  if (uLook.x > 0.) {
    vec3 hue = film(2. * thick * sqrt(1. - (1. - n.z * n.z) / 2.2));
    seen = mix(seen, dot(seen, vec3(.33)) * mix(hue, uHigh / max(uHigh.b, .05) * .6, .38) * 2.1, uLook.x * .9);
  }
  return seen;
}

/** How much the surface has to spare the text here; next to the text it lets the dark rim be */
float quiet(vec2 p, float d) {
  float q = 0.;
  for (int i = 0; i < ${LINES}; i++) {
    if (uText[i].z <= 0.) break;
    vec2 t = max(abs(p - uText[i].xy) - uText[i].zw - 1.5, 0.);
    q = max(q, 1. - smoothstep(0., 7., length(t * vec2(.3, 1.))));
  }
  return q * mix(smoothstep(3., 15., d), 1., q * q * q);
}

vec3 encode(vec3 c) { return mix(12.92 * c, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 v = vec2(0.), dx = v, dy = v, way;
  float d = edge(at, way), text = 0.;
  if (uMode == 2) {
    vec4 kept = texelFetch(uKept, ivec2(gl_FragCoord.xy), 0);
    v.x = kept.x;
    dx.x = kept.y;
    dy.x = kept.z;
    text = kept.w;
  }
  else if (d > -2.5 - uPx) {
    read(at, v, dx, dy);
    text = quiet(at, d);
  }
  if (uMode == 1) {
    color = vec4(v.x, dx.x, dy.x, text);
    return;
  }
  float cover = clamp((d + clamp(v.y * .8, -2.5, 2.5)) / uPx + .5, 0., 1.);

  vec3 c = vec3(0.), n = vec3(0.);
  vec2 lean = vec2(0.);
  float thick = 0.;
  if (cover > 0.) {
    lean = swell(at);
    n = facing(at, v, dx, dy, lean);
    if (uLook.x > 0.) {
      vec2 w = at / 90.;
      thick = .62 + .16 * sin(w.x * 1.7 + w.y * 1.1 + uTime.x * .16 + uTime.y) + .1 * sin(w.x * -2.6 + w.y * 2.9 - uTime.x * .11) + v.y * .03;
    }
  }
  // Where the surface is nearly flat, one look shows the same as four
  vec2 bend = fwidth(n.xy);
  if (cover > 0.) {
    if (max(bend.x, bend.y) < .006) c = metal(at, n, thick);
    else {
      for (int i = 0; i < 4; i++) {
        vec2 o = (vec2(float(i & 1), float(i >> 1)) - .5) * mat2(.45, .22, -.22, .45) * uPx;
        c += metal(at + o, facing(at + o, v + dx * o.x + dy * o.y, dx, dy, lean), thick);
      }
      c *= .25;
    }
    c *= 1. + uTime.z * .25;
    // Lamps burn out towards white instead of clipping
    float over = max(max(c.r, max(c.g, c.b)) - .8, 0.);
    c = mix(c, vec3(1.), 1. - exp(-over * .9));
    c = min(c, 1.);
    float l = dot(c, LUMA), lo = uLook.z, hi = uLook.w;
    float lifted = lo + .5 * (l - lo + sqrt((l - lo) * (l - lo) + .004));
    float held = clamp(lo > hi - .3 && hi < .2 || lo <= 0. ? hi * (1. - exp(-l / hi)) : lifted, lo, hi);
    vec3 hue = c / max(l, 1e-3);
    vec3 fit = held < l ? c * held / l : c + (held - l) * mix(uHigh / max(dot(uHigh, LUMA), .05), vec3(1.), .3);
    c = mix(c, fit, text);
  }
  c = encode(clamp(c, 0., 1.)) + (hash(gl_FragCoord.xy) - .5) / 255.;

  // Shadow on the page: tight where it touches, wide and soft below
  float shade = 0.;
  if (cover < 1.) {
    vec2 none;
    float tight = 1. / (1. + exp(-(edge(at - vec2(0., 1.2), none) + .4) / 1.1));
    float wide = 1. / (1. + exp(-(edge(at - vec2(0., 5.), none) - 1.) / 3.6));
    shade = max((tight + wide) * mix(.5, .3, step(.2, uPage.g)) - .004, 0.);
  }
  color = vec4(c, 1.) * cover + vec4(0., 0., 0., shade) * (1. - cover);
}`

export interface Look {
  metal: Metal
  page: Rgb
  /** Darkest and lightest the surface may get behind the text, as luminance */
  range: [number, number]
  time: number
  seed: number
  /** A passing change of light, 0–1 */
  flash: number
}

export interface Picture {
  ctx: CanvasRenderingContext2D
  /** Size in layout px, and the middle of the bead in it */
  w: number
  h: number
  x: number
  y: number
  dpr: number
  /** Middle and half the size of each line, from the middle of the bead */
  text: Float32Array
  /** Changes with the bead or the text */
  stamp: number
}

/** The shape of one bead at rest, per canvas px, so that only its light is worked out again */
export interface Kept { forge?: Forge, texture?: WebGLTexture, w: number, h: number, key: string, next: string }

/** Largest picture in px whose shape is kept */
const MOST = 2e6

/** One WebGL context for every instance on the page; each copies its part onto its own 2D canvas */
class Forge {
  readonly cv = document.createElement('canvas')
  private gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false })
  private at: Record<string, WebGLUniformLocation | null> = {}
  private frame: WebGLFramebuffer | null = null
  private none: WebGLTexture | null = null
  /** The bead whose grid the texture holds, and since which change */
  private sent: { bead?: Bead, turn: number, nx: number, ny: number } = { turn: 0, nx: 0, ny: 0 }
  users = 0

  constructor() {
    const gl = this.gl
    if (!gl) return
    const id = gl.createProgram()!
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(shader))
      gl.attachShader(id, shader)
    }
    gl.linkProgram(id)
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) {
      this.gl = null
      return
    }
    gl.useProgram(id)
    const n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < n; i++) {
      const { name } = gl.getActiveUniform(id, i)!
      this.at[name.replace('[0]', '')] = gl.getUniformLocation(id, name)
    }
    gl.uniform1i(this.at.uKept!, 1)
    if (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')) this.frame = gl.createFramebuffer()
    gl.activeTexture(gl.TEXTURE1)
    this.none = this.texture(1, 1)
    gl.activeTexture(gl.TEXTURE0)
    this.texture()
  }

  /** A new texture on the active unit */
  private texture(w = 0, h = 0) {
    const gl = this.gl!
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    if (w) gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h)
    for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, side, gl.NEAREST)
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE)
    return texture
  }

  /** Sends the grid of a bead, if it is not there yet */
  private send(bead: Bead) {
    const gl = this.gl!
    const { sent } = this
    if (sent.bead === bead && sent.turn === bead.turn) return
    const { nx, ny } = bead
    if (sent.nx === nx && sent.ny === ny) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, nx, ny, gl.RG, gl.FLOAT, bead.show())
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, nx, ny, 0, gl.RG, gl.FLOAT, bead.show())
    this.sent = { bead, turn: bead.turn, nx, ny }
  }

  /** Whether the kept shape fits this picture; stores it once a picture comes back unchanged */
  private keep(kept: Kept, bead: Bead, pic: Picture, w: number, h: number) {
    const gl = this.gl!
    if (!this.frame || !bead.flat || w * h > MOST) return false
    const key = [w, h, pic.x, pic.y, pic.stamp].join()
    if (kept.forge === this && kept.key === key) return true
    if (kept.next !== key) {
      kept.next = key
      return false
    }
    gl.activeTexture(gl.TEXTURE1)
    if (kept.forge !== this || kept.w !== w || kept.h !== h) {
      this.drop(kept)
      const texture = this.texture(w, h)
      if (!texture) return false
      Object.assign(kept, { forge: this, texture, w, h })
    }
    gl.bindTexture(gl.TEXTURE_2D, this.none)
    gl.activeTexture(gl.TEXTURE0)
    this.send(bead)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, kept.texture!, 0)
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    if (ok) {
      gl.uniform1i(this.at.uMode!, 1)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      kept.key = key
    }
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    if (!ok) {
      this.frame = null
      this.drop(kept)
    }
    return ok
  }

  drop(kept: Kept) {
    if (kept.forge === this && kept.texture) this.gl?.deleteTexture(kept.texture)
    Object.assign(kept, { forge: undefined, texture: undefined, w: 0, h: 0, key: '' })
  }

  get lost() {
    return !!this.gl?.isContextLost()
  }

  get ok() {
    return !!this.gl && !this.lost
  }

  draw(bead: Bead, pic: Picture, look: Look, kept: Kept) {
    const { ctx, w, h, dpr } = pic
    const { gl, at } = this
    if (!gl || !this.ok) return false
    const cw = ctx.canvas.width
    const ch = ctx.canvas.height
    // The shared canvas only grows, so instances don't reallocate it in turn
    if (this.cv.width < cw) this.cv.width = cw
    if (this.cv.height < ch) this.cv.height = ch
    gl.viewport(0, 0, cw, ch)
    const { metal } = look
    gl.uniform2f(at.uView!, w, h)
    gl.uniform2f(at.uMid!, pic.x, pic.y)
    gl.uniform3f(at.uBox!, bead.hw, bead.hh, bead.r)
    gl.uniform4f(at.uGrid!, bead.nx, bead.ny, bead.cell, bead.rim)
    gl.uniform1f(at.uShade!, bead.dome)
    gl.uniform3f(at.uHigh!, ...metal.high)
    gl.uniform3f(at.uLow!, ...metal.low)
    gl.uniform3f(at.uPage!, ...look.page)
    gl.uniform4f(at.uLook!, metal.film, metal.bright, ...look.range)
    gl.uniform3f(at.uTime!, look.time, look.seed, look.flash)
    gl.uniform4fv(at.uText!, pic.text)
    gl.uniform1f(at.uPx!, 1 / dpr)
    const drift = 0.05 * Math.sin(look.time * 0.31 + look.seed) + look.flash * 0.22
    const tilt = -0.42 + 1.22 * metal.bright + drift
    const turn = 0.16 * Math.sin(look.time * 0.23 + look.seed * 2)
    gl.uniform4f(at.uTurn!, Math.cos(tilt), Math.sin(tilt), Math.cos(turn), Math.sin(turn))
    const tint = (t: number) => metal.low.map((v, i) => v + (metal.high[i]! - v) * t) as Rgb
    gl.uniform3f(at.uDeep!, ...tint(0.1))
    gl.uniform3f(at.uMiddle!, ...tint(0.55))
    gl.uniform3f(at.uLamp!, ...tint(0.91))
    const still = this.keep(kept, bead, pic, cw, ch)
    if (still) {
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, kept.texture!)
      gl.activeTexture(gl.TEXTURE0)
    }
    else this.send(bead)
    gl.uniform1i(at.uMode!, still ? 2 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, cw, ch)
    ctx.drawImage(this.cv, 0, this.cv.height - ch, cw, ch, 0, 0, cw, ch)
    return true
  }

  leave() {
    this.users--
    if (!this.users) this.cv.width = this.cv.height = 1
  }
}

let forge: Forge | undefined

export function joinForge() {
  if (!forge || (!forge.ok && !forge.users) || forge.lost) forge = new Forge()
  forge.users++
  return forge
}
export type { Forge }
