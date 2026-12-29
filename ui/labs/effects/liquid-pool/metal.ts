import type { Metal } from './liquids'
import type { Pool } from './pool'

export const LINES = 14
export const SWELLS = 5

export interface Picture {
  ctx: CanvasRenderingContext2D
  /** The canvas's top left from the control's, and its size, in layout px */
  x: number
  y: number
  w: number
  h: number
  /** Canvas px per layout px */
  density: number
  pool: Pool
  metal: Metal
  /** Text on it is dark (1) or light (0) */
  ink: number
  dark: boolean
  /** Strength of the relief, 0–2 */
  relief: number
  /** Sway of the lamps, and an extra light for a moment */
  sway: number
  flash: number
  /** Slow swells: how steep each is now, across and down, and the half waves of the first */
  swells: Float32Array
  halves: [number, number]
  /** Boxes of text and icons: left, top, width, height */
  text: Float32Array
  /** Nothing but the light moves */
  still: boolean
  /** Changes with the field and the text */
  stamp: number
}

/** The shape of one pool at rest, per canvas px, so that only its light is worked out again */
export interface Kept { studio?: Studio, texture?: WebGLTexture, w: number, h: number, key: string, next: string }

/** Largest picture in px whose shape is kept */
const MOST = 2e6

const VERTEX = `#version 300 es
void main() {
  gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.);
}`

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D field, kept;
uniform vec4 view, round_, text[${LINES}];
/** Steepness of each swell across and down, and how many half waves they have there */
uniform vec2 swells[${SWELLS}], halves;
uniform vec2 size, grid, body;
/** Turn and height of the lamps */
uniform vec3 base, upper, lower, lamps;
uniform float high, cell, density, film, gain, ink, dark, relief, sway, flash, most;
/** 0 reads the field, 1 stores what a pool at rest needs of it, 2 reads that back */
uniform int mode;
out vec4 color;

// Cubic B-spline in four taps: smooth slopes from a coarse grid
vec2 sheet(vec2 p) {
  vec2 q = p / cell, i = floor(q), f = q - i;
  vec2 g = 1. - f, a = g * g * g / 6., d = f * f * f / 6.;
  vec2 b = (4. - 6. * f * f + 3. * f * f * f) / 6., c = 1. - a - b - d;
  vec2 s0 = a + b, s1 = c + d;
  vec2 t0 = (i - .5 + b / s0) / grid, t1 = (i + 1.5 + d / s1) / grid;
  return s0.y * (s0.x * texture(field, t0).rg + s1.x * texture(field, vec2(t1.x, t0.y)).rg)
    + s1.y * (s0.x * texture(field, vec2(t0.x, t1.y)).rg + s1.x * texture(field, t1).rg);
}

float inset(vec2 p, float least) {
  vec2 c = p - size * .5;
  float r = c.y < 0. ? (c.x < 0. ? round_.x : round_.y) : (c.x < 0. ? round_.w : round_.z);
  r = max(r, least);
  vec2 q = abs(c) - size * .5 + r;
  return r - length(max(q, 0.)) - min(max(q.x, q.y), 0.);
}

float both(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.) / k;
  return min(a, b) - h * h * k * .25;
}

float span(float v, float from, float to, float soft) {
  return smoothstep(from - soft, from + soft, v) * (1. - smoothstep(to - soft, to + soft, v));
}

// The studio: q runs from 0 straight above to 1 at the horizon and 2 straight below; y is up
vec3 studio(vec2 q, vec3 ground) {
  float l = length(q);
  vec2 t = vec2(lamps.x * q.x - lamps.y * q.y, lamps.y * q.x + lamps.x * q.y + lamps.z);
  float side = abs(t.x + .05);
  // A large soft lamp, brightest along its lower side, where it ends in a sharp edge
  float lamp = smoothstep(-.03, .012, t.y) * (.3 + .95 * exp(-pow(max(t.y - .05, 0.) / .2, 2.))) * (1. - .5 * smoothstep(.15, .8, side)) * (1. - smoothstep(.3, .62, t.y));
  float wall = .17 * smoothstep(.02, .5, t.y);
  float strip = span(t.y, .6, .74, .05) * span(t.x, -.95, .7, .16) * 1.5;
  float window_ = span(t.x, .72, .86, .05) * span(t.y, -.45, .5, .14) * .8;
  // Under that edge it is dark, and further down a pale floor
  float floor_ = .03 + .5 * smoothstep(-.1, -.36, t.y) * (1. - smoothstep(-.42, -.7, t.y)) * (1. - .6 * smoothstep(.2, .9, side));
  float low = 1. - smoothstep(-.12, .02, t.y);
  vec3 c = upper * (lamp + strip + window_ + wall * (1. - low)) + lower * (floor_ * low + .04 * lamp);
  return mix(c, ground * (1. - .75 * smoothstep(1.15, 1.8, l)) * (1. + .5 * q.y), smoothstep(.98, 1.2, l));
}

vec3 oil(float path) {
  vec3 c = .5 - .5 * cos(6.28319 * path * vec3(1., 1.17, 1.42));
  return c;
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

/** Cosine and sine of the sum of two angles */
vec2 add(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.y * b.x + a.x * b.y); }
vec2 ring(float a) { return vec2(cos(a), sin(a)); }

/** Slope of the slow standing waves, in the order of useLiquidPool */
vec2 swell(vec2 p) {
  vec2 at = 3.14159265 * p / size;
  vec2 x1 = ring(at.x), x = ring(at.x * halves.x), x2 = add(x, x1), x3 = add(x2, x1);
  vec2 y1 = ring(at.y), y = ring(at.y * halves.y), y2 = add(y, y1);
  return vec2(swells[0].x * x.y, swells[1].y * (halves.y > 0. ? y.y : y1.y))
    + swells[2] * vec2(x2.y * y.x, x2.x * y.y)
    + swells[3] * vec2(x.y * y2.x, x.x * y2.y)
    + swells[4] * vec2(x3.y * y1.x, x3.x * y1.y);
}

void main() {
  vec2 p = view.xy + vec2(gl_FragCoord.x, high - gl_FragCoord.y) / density;
  vec2 c = (p - size * .5) / (size * .5);
  c.y = clamp((p.y - body.x) / body.y * 2. - 1., -1.1, 1.);
  // Slope of the surface, and per px at rest: that slope, how far waves reach and how near text is
  vec2 g;
  vec4 held = mode == 2 ? texelFetch(kept, ivec2(gl_FragCoord.xy), 0) : vec4(0., 0., -1., 0.);
  float cover = 1., shade = 0., lift = 0., free = held.z, calm = held.w;
  if (free < -1.5) {
    color = vec4(vec3(0.), held.x);
    return;
  }
  if (free >= 0.) g = held.xy;
  else {
    float wall = inset(p, 0.);
    if (wall < -8.) {
      color = vec4(0., 0., mode == 1 ? -2. : 0., 0.);
      return;
    }
    vec2 s = sheet(p);
    cover = clamp(min(s.x, wall) * density + .5, 0., 1.);

    // How near text is, 1 right under it
    calm = text[0].z > 0. ? .18 : 0.;
    float soft = clamp(size.y * .28, 13., 40.);
    for (int i = 0; i < ${LINES}; i++) {
      if (text[i].z <= 0.) break;
      vec2 t = max(abs(p - text[i].xy - text[i].zw * .5) - text[i].zw * .5 - 2., 0.);
      // Overlapping zones flow together, which leaves no seams between lines
      calm += (1. - calm) * (1. - smoothstep(0., 1., length(t * vec2(.45, 1.1)) / soft));
    }

    if (cover < 1.) {
      // Its shadow on the ground, tight where it touches and soft further out
      vec2 q = p - vec2(0., 2.2);
      float off = max(-both(sheet(q).x, inset(q, 0.), 3.), 0.);
      shade = clamp(exp(-off / 2.6) * mix(.26, .6, dark) + exp(-off * off / 49.) * mix(.1, .3, dark), 0., 1.);
      shade *= smoothstep(-most * .96, -most * .55, s.x) * smoothstep(-8., -1., wall) * (wall < 0. ? .6 : 1.) * (1. - .9 * calm);
      if (cover <= 0. || mode == 1) {
        color = mode == 1 ? vec4(shade, 0., cover > 0. ? -1. : -2., 0.) : vec4(vec3(0.), shade);
        return;
      }
    }

    float rim = clamp(size.y * .3, 6., 15.);
    // Rounder further in, so the rim has no mitred corners
    float least = min(rim * 1.25, min(size.x, size.y) * .5), k = rim * .8, e = .7;
    vec2 sx = sheet(p + vec2(e, 0.)), sy = sheet(p + vec2(0., e));
    float d = both(s.x, inset(p, least), k);
    vec2 slope = (vec2(both(sx.x, inset(p + vec2(e, 0.), least), k), both(sy.x, inset(p + vec2(0., e), least), k)) - d) / e;

    // Height falls away steeply at the edge, as surface tension holds it, and very gently further in
    float fall = 1. - clamp(d / rim, 0., 1.);
    g = slope * 1.1 * fall * fall * fall / sqrt(1. - fall * fall + .02);
    g -= relief * .1 * c * c * c * vec2(min(1., 60. / size.x + .4), 1.);
    free = smoothstep(0., rim, d);
    if (mode == 1) {
      color = vec4(g, free, calm);
      return;
    }
    g += vec2(sx.y - s.y, sy.y - s.y) / e * free * relief;
    lift = s.y;
  }
  g -= swell(p) * free * relief;
  vec3 n = normalize(vec3(-g, 1.));

  vec3 r = vec3(2. * n.z * n.xy, 2. * n.z * n.z - 1.);
  float turn = acos(clamp(r.z, -1., 1.)) * .63662;
  vec2 at = r.xy / max(length(r.xy), 1e-4) * turn * vec2(1., -1.);
  // The eye is near, so even a flat mirror shows more than one spot of the room
  at += vec2(c.x * min(.3, size.x / 900.), -c.y * mix(.16, .3, smoothstep(30., 160., size.y)));
  vec3 page = dark > .5 ? vec3(.1) : vec3(.34);
  vec3 lit = studio(at, page) * (1. + flash) * gain;

  vec3 metal = base;
  if (film > 0.) {
    float path = .95 + .55 * at.y + .35 * at.x + .3 * sin(p.x * .013 + sway * .6) * cos(p.y * .017 - sway * .4) + lift * .05;
    vec3 hue = oil(path);
    metal = mix(metal, hue * .75 + .05, film * .85);
  }
  vec3 seen = lit * mix(metal, vec3(1.), pow(1. - n.z, 5.) * .85);
  seen = 1. - exp(-seen * 1.75);

  // Ground under text keeps to the light or the dark half, so the text on it can always be read
  float y = dot(seen, vec3(.2126, .7152, .0722));
  if (ink > .5) {
    float to = y < .66 ? .33 + .33 * y / .66 : y;
    vec3 fill = metal / max(dot(metal, vec3(.2126, .7152, .0722)), .05);
    vec3 up = seen + (to - y) * fill;
    // What a channel cannot hold goes to the others
    vec3 over = max(up - 1., 0.);
    up = min(up, 1.) + dot(over, vec3(.2126, .7152, .0722));
    seen = mix(seen, min(up, 1.), calm);
  }
  else {
    float to = .15 * (1. - exp(-y / .15));
    seen = mix(seen, seen * to / max(y, 1e-4), calm);
  }

  seen = mix(seen * 12.92, 1.055 * pow(max(seen, 0.), vec3(1. / 2.4)) - .055, step(.0031308, seen));
  seen += (hash(gl_FragCoord.xy) - .5) / 255.;
  color = vec4(clamp(seen, 0., 1.) * cover, cover + shade * (1. - cover));
}`

/** One WebGL context for every pool on the page; each copies its part onto its own 2D canvas */
class Studio {
  readonly cv = document.createElement('canvas')
  private gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false })
  private id: WebGLProgram | undefined
  private at: Record<string, WebGLUniformLocation | null> = {}
  private frame: WebGLFramebuffer | null = null
  private none: WebGLTexture | null = null
  users = 0

  constructor() {
    const gl = this.gl
    if (!gl) return
    const id = gl.createProgram()!
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(id, shader)
    }
    gl.linkProgram(id)
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) return
    const n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < n; i++) {
      const { name } = gl.getActiveUniform(id, i)!
      this.at[name.replace('[0]', '')] = gl.getUniformLocation(id, name)
    }
    this.id = id
    gl.useProgram(id)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.uniform1i(this.at.kept ?? null, 1)
    if (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')) this.frame = gl.createFramebuffer()
    gl.activeTexture(gl.TEXTURE1)
    this.none = this.shape(1, 1)
    gl.activeTexture(gl.TEXTURE0)
  }

  /** A new texture on the active unit that holds a shape */
  private shape(w: number, h: number) {
    const gl = this.gl!
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h)
    for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, side, gl.NEAREST)
    return texture
  }

  /** Whether the kept shape fits this picture; stores it once a picture comes back unchanged */
  private keep(held: Kept, o: Picture, w: number, h: number) {
    const gl = this.gl!
    if (!this.frame || !o.still || w * h > MOST) return false
    const key = [w, h, o.x, o.y, o.density, o.relief, o.dark, o.stamp].join()
    if (held.studio === this && held.key === key) return true
    if (held.next !== key) {
      held.next = key
      return false
    }
    gl.activeTexture(gl.TEXTURE1)
    if (held.studio !== this || held.w !== w || held.h !== h) {
      this.forget(held)
      const texture = this.shape(w, h)
      if (!texture) return false
      Object.assign(held, { studio: this, texture, w, h })
    }
    gl.bindTexture(gl.TEXTURE_2D, this.none)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, held.texture!, 0)
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    if (ok) {
      gl.uniform1i(this.at.mode ?? null, 1)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      held.key = key
    }
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    if (!ok) {
      this.frame = null
      this.forget(held)
    }
    return ok
  }

  forget(held: Kept) {
    if (held.studio === this && held.texture) this.gl?.deleteTexture(held.texture)
    Object.assign(held, { studio: undefined, texture: undefined, w: 0, h: 0, key: '' })
  }

  get lost() {
    return !!this.gl?.isContextLost()
  }

  get ok() {
    return !!this.id && !this.lost
  }

  /** The height field of a pool, sent again only after it moved */
  sheet(pool: Pool, texture: WebGLTexture | undefined, stale: boolean) {
    const gl = this.gl!
    if (texture && !stale) return texture
    if (!texture) {
      texture = gl.createTexture()!
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG16F, pool.nx, pool.ny)
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, key, value)
    }
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, pool.nx, pool.ny, gl.RG, gl.FLOAT, pool.field)
    return texture
  }

  drop(texture: WebGLTexture | undefined) {
    if (texture) this.gl?.deleteTexture(texture)
  }

  draw(o: Picture, texture: WebGLTexture, held: Kept) {
    const gl = this.gl!
    const { at } = this
    const { width: w, height: h } = o.ctx.canvas
    // The shared canvas only grows, so instances don't reallocate it in turn
    if (this.cv.width < w) this.cv.width = w
    if (this.cv.height < h) this.cv.height = h
    gl.viewport(0, 0, w, h)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(0, 0, w, h)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    const { pool, metal } = o
    const one = (name: string, v: number) => gl.uniform1f(at[name] ?? null, v)
    gl.uniform4f(at.view ?? null, o.x, o.y, o.w, o.h)
    gl.uniform4f(at.round_ ?? null, ...pool.basin.r)
    gl.uniform2f(at.size ?? null, pool.basin.w, pool.basin.h)
    gl.uniform2f(at.body ?? null, pool.top, Math.max(24, pool.basin.h - pool.top))
    gl.uniform2f(at.grid ?? null, pool.nx, pool.ny)
    gl.uniform3f(at.base ?? null, ...metal.base)
    gl.uniform3f(at.upper ?? null, ...metal.upper)
    gl.uniform3f(at.lower ?? null, ...metal.lower)
    gl.uniform2fv(at.swells ?? null, o.swells)
    gl.uniform2f(at.halves ?? null, ...o.halves)
    const turn = -0.42 + 0.07 * Math.sin(o.sway)
    gl.uniform3f(at.lamps ?? null, Math.cos(turn), Math.sin(turn), 0.035 * Math.sin(o.sway * 0.73 + 1))
    gl.uniform4fv(at.text ?? null, o.text)
    one('high', h)
    one('cell', pool.cell)
    one('density', o.density)
    one('film', metal.film)
    one('gain', metal.gain)
    one('ink', o.ink)
    one('dark', o.dark ? 1 : 0)
    one('relief', o.relief)
    one('sway', o.sway)
    one('flash', o.flash)
    one('most', pool.most)
    const still = this.keep(held, o, w, h)
    if (still) {
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, held.texture!)
      gl.activeTexture(gl.TEXTURE0)
    }
    gl.uniform1i(at.mode ?? null, still ? 2 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    o.ctx.setTransform(1, 0, 0, 1, 0, 0)
    o.ctx.globalCompositeOperation = 'copy'
    o.ctx.drawImage(this.cv, 0, this.cv.height - h, w, h, 0, 0, w, h)
    o.ctx.globalCompositeOperation = 'source-over'
  }

  leave() {
    this.users--
    if (!this.users) this.cv.width = this.cv.height = 1
  }
}

let studio: Studio | undefined

export function joinStudio() {
  if (!studio || (!studio.ok && !studio.users) || studio.lost) studio = new Studio()
  studio.users++
  return studio
}
export type { Studio }
