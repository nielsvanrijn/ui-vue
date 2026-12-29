import type { Look } from './liquids'
import { boxDistance } from './math'
import { COLUMNS, ROWS, type Waves } from './waves'

export const MOST = 48
/** Beads one tile of the picture can take into account */
const NEAR = 16
/** Text and icons that need calm metal behind them */
export const CALM = 6

export interface Scene {
  ctx: CanvasRenderingContext2D
  /** Layout px of the canvas, and canvas px per layout px */
  w: number
  h: number
  density: number
  /** Middle of the control on the canvas, half its size, and its corner radius */
  box: { x: number, y: number, hw: number, hh: number, r: number }
  /** Width of the rounded edge of the liquid */
  edge: number
  look: Look
  /** 1 for a dark label, -1 for a light one */
  ink: number
  dark: boolean
  /** How far the lamps have drifted */
  drift: [number, number]
  time: number
  /** Extra light, for reduced motion */
  flash: number
  contrast: number
  /** Opacity of the dish under the metal */
  dish: number
  /** Beads as x, y, radius, stretch and stretch direction, spread 0–1, slack; none for a closed skin */
  count: number
  beads: Float32Array
  forms: Float32Array
  /** Left, top, right and bottom of what stands on it, from the middle */
  calm: Float32Array
  /** Distance in px at which metal joins */
  neck: number
  waves: Waves
}

const VERTEX = `#version 300 es
uniform vec4 uView;
/** A tile as a part of the canvas, and the beads that count in it */
layout(location = 0) in vec4 aTile;
layout(location = 1) in uvec4 aNear;
out vec2 p;
flat out uvec4 near_;
void main() {
  vec2 c = aTile.xy + vec2(gl_VertexID & 1, gl_VertexID >> 1) * aTile.zw;
  near_ = aNear;
  p = c * uView.xy - uView.zw;
  gl_Position = vec4(c.x * 2. - 1., 1. - c.y * 2., 0., 1.);
}`

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in vec2 p;
flat in uvec4 near_;
out vec4 color;
uniform vec4 uBox, uBead[${MOST}], uForm[${MOST}], uCalm[${CALM}], uGrid;
uniform vec3 uUp, uLow, uBed;
uniform vec3 uLook;
uniform vec4 uState;
uniform vec2 uDrift;
uniform float uDensity, uTime, uInk, uNeck;
uniform sampler2D uWaves;

const vec3 EYE = vec3(.2126, .7152, .0722);

/** 1 at the low end, 0 at the high end */
float fall(float from, float to, float x) { return 1. - smoothstep(to, from, x); }

/** Direction and distance to the outline of the control */
vec3 outline(vec2 q, float r) {
  vec2 a = abs(q) - uBox.xy + r;
  vec2 m = max(a, 0.);
  float l = length(m);
  vec2 g = l > 0. ? m / l : (a.x > a.y ? vec2(1., 0.) : vec2(0., 1.));
  return vec3(g * sign(q), l + min(max(a.x, a.y), 0.) - r);
}

float lamp(vec3 r, vec3 at, vec3 across, vec2 size, float soft) {
  float k = dot(r, at);
  if (k < .12) return 0.;
  vec3 up = cross(at, across);
  vec2 q = abs(vec2(dot(r, across), dot(r, up)) / k) - size;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
  return 1. - smoothstep(-soft, soft, d);
}

/** What the metal mirrors in a direction: light from above and light from below, each with its own hue */
vec2 studio(vec3 r, float soft) {
  float sky = uLook.x, page = uState.x;
  float high = -r.y * .86 - r.x * .42;
  // The ceiling ends in dark walls, sooner on the near side
  float roof = smoothstep(.34 - soft * .5, .74 + soft * .5, r.z + .2 * high);
  // Straight above hangs a wide window with a dark beam under it: what a flat skin shows
  float over = r.y + r.x * .3 + .05 * sin(r.x * 9.);
  float panes = mix(mix(.5, .3, fall(.45, .25, sky)), 1.42, fall(.05 + soft, -.05 - soft, over));
  panes = mix(panes, .92, smoothstep(.1, .3 + soft, over));
  float roofed = sky * mix(panes, mix(.74, 1.2, smoothstep(-.5, .5, high)), fall(.93, .7, r.z)) * roof;
  // The deeper colour lies in the shadows; a dark liquid glows in it and keeps the lighter one for its top light
  float beam = smoothstep(-.04 - soft, .06 + soft, over);
  float deep = mix(.62 * beam, .93 - .42 * fall(0., -.26, over), fall(.45, .25, sky));
  float up = roofed * (1. - deep) + 1.75 * lamp(r, normalize(vec3(-.36, -.72, .6)), normalize(vec3(.6, 0., .36)), vec2(.5, .19), .035 + soft);
  float low = roofed * deep * mix(1.15, 1.5, fall(.45, .25, sky)) + 1.15 * lamp(r, normalize(vec3(.42, .74, .52)), normalize(vec3(.52, 0., -.42)), vec2(.62, .055), .03 + soft * .8);
  // Bright horizon behind, dim in front
  float h = (r.z + .12) / (.12 + soft * .6);
  float rim = exp(-h * h) * mix(.16, 1.05, smoothstep(-.75, .7, high));
  up += rim * .7;
  low += rim * .5;
  // The page itself, darker close to where the metal touches it
  low += page * smoothstep(-1.02, -.3, r.z) * fall(.05, -.25, r.z) * .62;
  return vec2(up + .012, low + .012);
}

/** Light left by a film of oil, for how far it travels through it */
vec3 oil(float path) {
  vec3 wave = vec3(610., 540., 455.), blur = path * vec3(200., 190., 175.) / (wave * wave);
  return .5 - .5 * exp(-blur * blur * 2.) * cos(6.28319 * path / wave);
}

vec3 guard(vec3 c, float at) {
  float l = dot(c, EYE);
  vec3 kept = c;
  if (uInk > 0.) kept = c + max(0., .235 - l) * uBed / max(dot(uBed, EYE), .02);
  else {
    float knee = .1, top = .155;
    if (l > knee) kept = c * (knee + (top - knee) * (1. - exp(-(l - knee) / (top - knee)))) / l;
  }
  return mix(c, kept, at);
}

vec3 encode(vec3 c) {
  c = clamp(c, 0., 1.);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
}

float hash(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  float cap = uBox.w, k = uNeck;
  vec3 box = outline(p, uBox.z);
  float d = box.z, w = cap, e = 2.1, whole = 1.;
  // Further in, liquid rounds a tight corner off
  vec2 g = outline(p, min(min(uBox.x, uBox.y), max(uBox.z, cap * 1.15))).xy;

  if (near_.x > 0u) {
    float sum = 0., slack = 0., wide = 0., bend = 0., flat_ = 0.;
    vec2 lean = vec2(0.);
    for (int n = 0; n < ${NEAR}; n++) {
      int i = int(near_[n / 4] >> (n % 4 * 8) & 255u) - 1;
      if (i < 0) break;
      vec4 b = uBead[i], f = uForm[i];
      vec2 q = p - b.xy;
      float along = dot(q, f.xy);
      vec2 side = q - f.xy * along;
      float s = b.w;
      q = f.xy * along / s + side * sqrt(s);
      float l = length(q) + 1e-4;
      float a = exp(clamp((b.z - l) / k, -40., 40.));
      sum += a;
      lean += a * (f.xy * along / (s * s) + side * s) / l;
      slack += a * f.w;
      float r = min(b.z, cap);
      wide += a * mix(r, cap, f.z);
      bend += a * mix(1. + .5 * smoothstep(cap * .8, cap * 1.5, b.z), 2.1, f.z);
      flat_ += a * f.z;
    }
    float all = -k * log(max(sum, 1e-30));
    float in_ = 1. / max(sum, 1e-30);
    float held = box.z - slack * in_;
    whole = flat_ * in_;
    float km = mix(13., 3., whole * whole);
    float h = clamp(.5 + .5 * (all - held) / km, 0., 1.);
    d = mix(held, all, h) + km * h * (1. - h);
    g = mix(g, lean * in_, h);
    w = mix(cap, wide * in_, h);
    e = mix(2.1, bend * in_, h);
  }

  // The rounded edge is not equally wide all round
  w *= 1. + .2 * whole * sin(p.x * .027 + p.y * .051 + uTime * .19);

  float cover = clamp(.5 - d * uDensity, 0., 1.);
  float text = 0.;
  for (int i = 0; i < ${CALM}; i++) {
    vec4 c = uCalm[i];
    if (c.z <= c.x) break;
    vec2 q = max(max(c.xy - p, p - c.zw), 0.);
    text = max(text, 1. - smoothstep(1., 22., length(q)));
  }

  float shade = 0., under = 0.;
  vec3 dish = vec3(0.);
  if (cover < 1.) {
    // Contact shadow, a little below the metal
    float near = max(d - g.y * 2.5, 0.);
    shade = uState.y * exp(-near / max(w * .26, .8)) * mix(.45, 1., smoothstep(-1., .6, g.y)) * fall(14., 5., d);

    // The dish the metal lies in: satin, in shade under its upper edge and lit at the lower one
    float lip = exp(min(box.z, 0.) / 2.2) * uState.z;
    dish = uBed * (.9 + .3 * smoothstep(-1., 1., p.y / uBox.y) - .1 * p.x / uBox.x);
    dish *= 1. - .62 * exp(min(box.z, 0.) / 6.) * fall(.4, -.7, box.y);
    dish += (uBed + .06) * .7 * lip * smoothstep(.3, 1., box.y);
    dish *= 1. - .5 * exp(-max(d, 0.) / max(w * .3, 1.));
    dish = guard(dish, text);
    under = uState.z * clamp(.5 - (box.z + .8) * uDensity, 0., 1.);
  }

  vec3 metal = vec3(0.);
  if (cover > 0.) {
    float u = clamp(-d / w, 0., 1.);
    vec2 n = g * pow(1. - u, e) * .985;
    vec2 cell = (p + uBox.xy) / uGrid.z;
    vec2 wave = texture(uWaves, clamp(cell, vec2(.5), uGrid.xy - .5) / vec2(${COLUMNS}., ${ROWS}.)).xy;
    // Never quite flat: long swells that hardly move
    float t = uTime;
    wave += .034 * vec2(sin(p.x * .027 + p.y * .031 + t * .31), cos(p.x * .036 - p.y * .029 + t * .27) + .5 * sin(p.x * .071 + t * .4));
    n -= wave * whole;
    float l = length(n);
    n *= min(1., .992 / max(l, 1e-4));
    float nz = sqrt(1. - dot(n, n));
    float soft = min(.45, length(fwidth(n)) * .9);
    vec3 r = vec3(2. * nz * n, 2. * nz * nz - 1.);
    // The eye is close, so even a flat skin mirrors a sweep of the room
    r = normalize(r + vec3(p * vec2(.0022, .0062) * whole + uDrift, 0.));
    vec2 light = studio(r, soft);
    light = mix(uLook.x * vec2(.42, .2), light, uLook.z);
    float graze = pow(1. - nz, 5.);
    vec3 up = mix(uUp, vec3(1.), graze * .75), low = mix(uLow, vec3(1.), graze * .5);
    if (uLook.y > 0.) {
      float swirl = sin(p.x * .034 + 1.6 * sin(p.y * .05 + t * .11) + t * .13) + .6 * sin(p.y * .07 - p.x * .019 - t * .09);
      vec3 film = oil((560. + 95. * swirl) * (.42 + .58 * nz) + 120. * r.x - 90. * r.y);
      film = pow(film, vec3(1.35)) * 1.5;
      up = mix(up, film, uLook.y);
      low = mix(low, film, uLook.y);
    }
    metal = up * light.x + low * light.y;
    // The brightest lamps bleach the colour, as on film
    float peak = max(metal.r, max(metal.g, metal.b));
    metal += max(peak - .85, 0.) * .42;
    metal *= 1. + uState.w;
    metal = guard(metal, text);
  }

  float a = 1. - (1. - shade) * (1. - under);
  vec3 c = encode(dish) * under;
  c = c * (1. - cover) + encode(metal) * cover;
  a = a * (1. - cover) + cover;
  c += (hash(gl_FragCoord.xy) - .5) / 255. * a;
  color = vec4(clamp(c, 0., a), a);
}`

/** Smallest side of a tile in px */
const TILE = 28
/** Past this distance from the metal nothing shows, in px */
const REACH = 14

/** One WebGL context for every instance on the page; each copies its part onto its own 2D canvas */
class Painter {
  readonly cv = document.createElement('canvas')
  private gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false })
  private at: Record<string, WebGLUniformLocation | null> | undefined
  private program: WebGLProgram | undefined
  private failed = false
  private tiles: ArrayBuffer | undefined
  private readonly most = new Float32Array(MOST)
  /** The waves the texture holds, and since which change */
  private sent: Waves | undefined
  private turn = 0
  users = 0

  get lost() {
    return !!this.gl?.isContextLost()
  }

  get ok() {
    return !!this.gl && !this.failed && !this.lost
  }

  private open(gl: WebGL2RenderingContext) {
    const id = gl.createProgram()!
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(id, shader)
    }
    gl.linkProgram(id)
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) {
      this.failed = true
      if (import.meta.env?.DEV) console.error(gl.getAttachedShaders(id)?.map(s => gl.getShaderInfoLog(s)).join('\n'))
      return undefined
    }
    const at: Record<string, WebGLUniformLocation | null> = {}
    const n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(id, i)!.name
      at[name.replace('[0]', '')] = gl.getUniformLocation(id, name)
    }
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG16F, COLUMNS, ROWS)
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE)
    for (const way of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, way, gl.LINEAR)
    gl.useProgram(id)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    for (const at of [0, 1]) {
      gl.enableVertexAttribArray(at)
      gl.vertexAttribDivisor(at, 1)
    }
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0)
    gl.vertexAttribIPointer(1, 4, gl.UNSIGNED_INT, 32, 16)
    this.program = id
    return at
  }

  /** Fills the buffer with the tiles that have something to show, each with the beads near it; returns how many */
  private cut(s: Scene) {
    const { box, beads, forms, count, neck, w, h } = s
    const nx = count ? Math.ceil(w / TILE) : 1
    const ny = count ? Math.ceil(h / TILE) : 1
    if (!this.tiles || this.tiles.byteLength < nx * ny * 32) this.tiles = new ArrayBuffer(nx * ny * 32)
    const places = new Float32Array(this.tiles)
    const near = new Uint8Array(this.tiles)
    const tw = w / nx
    const th = h / ny
    const half = Math.hypot(tw, th) / 2
    const { most } = this
    let n = 0
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const cx = (x + 0.5) * tw - box.x
        const cy = (y + 0.5) * th - box.y
        // What each bead reaches at most in this tile, and the best of what they reach at least
        let sure = -Infinity
        let top = -Infinity
        for (let i = 0; i < count; i++) {
          const j = i * 4
          const qx = cx - beads[j]!
          const qy = cy - beads[j + 1]!
          const stretch = beads[j + 3]!
          const side = Math.sqrt(stretch)
          const along = (qx * forms[j]! + qy * forms[j + 1]!) / stretch
          const across = (qx * forms[j + 1]! - qy * forms[j]!) * side
          const slip = half * Math.max(1 / stretch, side)
          const mid = beads[j + 2]! - Math.sqrt(along * along + across * across)
          most[i] = mid + slip
          if (mid - slip > sure) sure = mid - slip
          if (mid + slip > top) top = mid + slip
        }
        if (count && top + neck * Math.log(count) < -REACH && boxDistance(cx, cy, box.hw, box.hh, box.r) - half > 1) continue
        places[n * 8] = x / nx
        places[n * 8 + 1] = y / ny
        places[n * 8 + 2] = 1 / nx
        places[n * 8 + 3] = 1 / ny
        const from = n++ * 32 + 16
        near.fill(0, from, from + NEAR)
        for (let k = 0; k < count && k < NEAR; k++) {
          let best = 0
          for (let i = 1; i < count; i++) if (most[i]! > most[best]!) best = i
          // A bead this much further away than another adds nothing to see
          if (most[best]! < sure - neck * 8) break
          near[from + k] = best + 1
          most[best] = -Infinity
        }
      }
    }
    return n
  }

  /** Draws a scene; false when WebGL2 is not there */
  draw(s: Scene) {
    if (!this.ok) return false
    const gl = this.gl!
    this.at ??= this.open(gl)
    const at = this.at
    if (!at || !this.program) return false
    const { width: cw, height: ch } = s.ctx.canvas
    // The shared canvas only grows, so instances don't reallocate it in turn
    if (this.cv.width < cw) this.cv.width = cw
    if (this.cv.height < ch) this.cv.height = ch
    gl.viewport(0, 0, cw, ch)
    const { box, look, waves } = s
    gl.uniform4f(at.uView!, s.w, s.h, box.x, box.y)
    gl.uniform4f(at.uBox!, box.hw, box.hh, box.r, s.edge)
    gl.uniform3f(at.uUp!, ...look.up)
    gl.uniform3f(at.uLow!, ...look.low)
    gl.uniform3f(at.uBed!, ...look.bed)
    gl.uniform3f(at.uLook!, look.sky, look.oil, s.contrast)
    gl.uniform4f(at.uState!, s.dark ? 0.06 : 0.85, s.dark ? 0.55 : 0.34, s.dish, s.flash)
    gl.uniform2f(at.uDrift!, ...s.drift)
    gl.uniform1f(at.uDensity!, s.density)
    gl.uniform1f(at.uTime!, s.time)
    gl.uniform1f(at.uInk!, s.ink)
    gl.uniform1f(at.uNeck!, s.neck)
    if (s.count) {
      gl.uniform4fv(at.uBead!, s.beads, 0, s.count * 4)
      gl.uniform4fv(at.uForm!, s.forms, 0, s.count * 4)
    }
    gl.uniform4fv(at.uCalm!, s.calm)
    gl.uniform4f(at.uGrid!, waves.nx, waves.ny, waves.cell, 0)
    if (this.sent !== waves || this.turn !== waves.turn) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, waves.nx, waves.ny, gl.RG, gl.FLOAT, waves.slopes, 0)
      this.sent = waves
      this.turn = waves.turn
    }
    const tiles = this.cut(s)
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(this.tiles!, 0, tiles * 32), gl.STREAM_DRAW)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, tiles)
    s.ctx.clearRect(0, 0, cw, ch)
    s.ctx.drawImage(this.cv, 0, this.cv.height - ch, cw, ch, 0, 0, cw, ch)
    return true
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
