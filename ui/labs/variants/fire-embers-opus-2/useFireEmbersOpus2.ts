import { onBeforeUnmount, onMounted, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

export interface FireOptions {
  /** Any CSS colour to tint the fire with; leave empty for the fire palette */
  color?: string
  /** Scales the fire, 0–2 */
  intensity?: number
}

export interface FireOrigin {
  x: number
  y: number
}

/**
 * - `blaze`: the whole top edge catches fire, spreading from the press point
 * - `ignite`: a fuse runs round the outline from the press point both ways, setting the edge alight
 * - `flare`: a quick jet from one point on the top edge, for buttons
 * - `douse`: puts the fire out; the outline cools from orange to dark red under a puff of smoke
 */
export type FirePreset = 'blaze' | 'ignite' | 'flare' | 'douse'

export interface FireBurst {
  preset?: FirePreset
  /** Colour for this burst only; defaults to the options' colour */
  color?: string
  /** Another element under the same canvas to burn around; defaults to the composable's target */
  target?: HTMLElement
  /** Intensity for this burst only, 0–2 */
  intensity?: number
}

interface Rgb { r: number, g: number, b: number }

interface Geometry {
  w: number
  h: number
  radius: number
  perimeter: number
  /** Offset of the element inside the canvas, in CSS px */
  ox: number
  oy: number
}

interface EdgePoint { x: number, y: number, nx: number, ny: number }

/** One trigger, burning along the outline from `s0` outwards */
interface Burn {
  preset: FirePreset
  s0: number
  age: number
  dur: number
  /** px/s the fire spreads at along the outline */
  speed: number
  power: number
}

/** The burning outline of one element: fuel and coal temperature sampled along it */
interface Fire {
  el: HTMLElement
  css: string
  look: Look
  g: Geometry
  n: number
  /** Px of outline per sample */
  step: number
  x: Float32Array
  y: Float32Array
  nx: Float32Array
  ny: Float32Array
  /** How hard each sample burns right now, 0–1.5 */
  fuel: Float32Array
  /** Temperature of the glowing outline, 0–1 */
  coal: Float32Array
  burns: Burn[]
  level: number
  /** Eased smoulder level */
  heat: number
  reduced: boolean
}

const TAU = Math.PI * 2
const COAL_STEPS = 64

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
const rgba = (c: Rgb, a: number) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${clamp01(a).toFixed(3)})`
const hex = (h: string): Rgb => ({ r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) })
const WHITE = { r: 255, g: 255, b: 255 }
const BLACK = { r: 0, g: 0, b: 0 }

function rampColor(stops: Rgb[], t: number): Rgb {
  const x = clamp01(t) * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(x))
  return mix(stops[i]!, stops[i + 1]!, x - i)
}

const HASH = new Float32Array(1024)
for (let i = 0; i < 1024; i++) {
  const v = Math.sin(i * 127.1 + 11.7) * 43758.5453
  HASH[i] = v - Math.floor(v)
}

/** Smooth 2D value noise, 0–1 */
function noise(x: number, y: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const fx = x - xi
  const fy = y - yi
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const a = HASH[(xi + yi * 57) & 1023]!
  const b = HASH[(xi + 1 + yi * 57) & 1023]!
  const c = HASH[(xi + (yi + 1) * 57) & 1023]!
  const d = HASH[(xi + 1 + (yi + 1) * 57) & 1023]!
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

/** Resolves any CSS colour (vars, oklch, …) to RGB by painting it */
function resolveColor(host: Element, css: string): Rgb | undefined {
  const probe = document.createElement('span')
  probe.style.color = css
  probe.style.display = 'none'
  host.appendChild(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  if (!computed) return undefined
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!c) return undefined
  c.fillStyle = '#000'
  c.fillStyle = computed
  c.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data
  return a ? { r: r!, g: g!, b: b! } : undefined
}

function isDark(host: Element) {
  const bg = getComputedStyle(host).getPropertyValue('--ui-bg').trim()
  const rgb = bg ? resolveColor(host, bg) : undefined
  if (rgb) return 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b < 128
  return matchMedia('(prefers-color-scheme: dark)').matches
}

/** Point and outward normal at arc length `s` along a rounded rect, clockwise from the top-left */
function edgeAt(g: Geometry, s: number): EdgePoint {
  const { w, h, radius: r } = g
  const arc = (Math.PI / 2) * r
  const segs = [w - 2 * r, arc, h - 2 * r, arc, w - 2 * r, arc, h - 2 * r, arc]
  let d = ((s % g.perimeter) + g.perimeter) % g.perimeter
  let i = 0
  while (i < 7 && d > segs[i]!) d -= segs[i++]!
  const corner = (cx: number, cy: number, from: number) => {
    const a = from + (r ? d / r : 0)
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) }
  }
  switch (i) {
    case 0: return { x: r + d, y: 0, nx: 0, ny: -1 }
    case 1: return corner(w - r, r, -Math.PI / 2)
    case 2: return { x: w, y: r + d, nx: 1, ny: 0 }
    case 3: return corner(w - r, h - r, 0)
    case 4: return { x: w - r - d, y: h, nx: 0, ny: 1 }
    case 5: return corner(r, h - r, Math.PI / 2)
    case 6: return { x: 0, y: h - r - d, nx: -1, ny: 0 }
    default: return corner(r, r, Math.PI)
  }
}

function nearestEdge(g: Geometry, x: number, y: number) {
  // Push presses inside the element out past the edge along the ray from its centre
  const dx = (x - g.w / 2) / (g.w / 2)
  const dy = (y - g.h / 2) / (g.h / 2)
  const k = 1.5 / Math.max(Math.abs(dx), Math.abs(dy), 0.01)
  if (k > 1) {
    x = g.w / 2 + dx * k * (g.w / 2)
    y = g.h / 2 + dy * k * (g.h / 2)
  }
  let best = 0
  let dist = Infinity
  for (let i = 0; i < 128; i++) {
    const s = (i / 128) * g.perimeter
    const p = edgeAt(g, s)
    const d = (p.x - x) ** 2 + (p.y - y) ** 2
    if (d < dist) {
      dist = d
      best = s
    }
  }
  return best
}

function softSprite(color: Rgb, falloff: [number, number][]) {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')!
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  for (const [at, a] of falloff) grad.addColorStop(at, rgba(color, a))
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)
  return c
}

/** Colour strings for the outline by temperature, dark red and faint up to near-white */
function coalStyles(stops: Rgb[]) {
  return Array.from({ length: COAL_STEPS + 1 }, (_, i) => {
    const t = i / COAL_STEPS
    return rgba(rampColor(stops, 1 - t ** 0.85), Math.min(1, t * 1.7) ** 1.2)
  })
}

function sampleOutline(f: Fire) {
  const { g } = f
  f.n = Math.max(48, Math.min(400, Math.round(g.perimeter / 3)))
  f.step = g.perimeter / f.n
  for (const key of ['x', 'y', 'nx', 'ny', 'fuel', 'coal'] as const) {
    if (f[key].length !== f.n) f[key] = new Float32Array(f.n)
  }
  for (let i = 0; i < f.n; i++) {
    const p = edgeAt(g, i * f.step)
    f.x[i] = p.x
    f.y[i] = p.y
    f.nx[i] = p.nx
    f.ny[i] = p.ny
  }
}

/** Quick catch, long uneven burn-down */
const envelope = (t: number) => t <= 0 || t >= 1 ? 0 : t < 0.14 ? smooth(0, 0.14, t) : (1 - (t - 0.14) / 0.86) ** 1.25

/** Advances the burns of one outline and leaves the result in `fuel` and `coal` */
function burnOutline(f: Fire, dt: number, time: number) {
  const { g, n } = f
  f.heat += (f.level - f.heat) * (1 - Math.exp(-dt * 3))
  if (f.level === 0 && f.heat < 0.01) f.heat = 0
  for (let k = f.burns.length - 1; k >= 0; k--) {
    const b = f.burns[k]!
    b.age += dt
    if (b.age > b.dur * 1.3 + g.perimeter / 2 / b.speed) f.burns.splice(k, 1)
  }
  // Flames from the smoulder start at about a third of its range
  const low = f.reduced ? 0 : smooth(0.25, 1, f.heat)
  for (let i = 0; i < n; i++) {
    const s = i * f.step
    const top = clamp01((-f.ny[i]! - 0.2) / 0.6)
    let fuel = 0
    if (low && top) fuel = low * top * (0.12 + 0.75 * smooth(0.35, 0.85, noise(s * 0.035 + 3, time * 0.7)))
    for (const b of f.burns) {
      if (f.reduced) continue
      let d = Math.abs(s - b.s0) % g.perimeter
      d = Math.min(d, g.perimeter - d)
      const local = b.age - d / b.speed
      if (local <= 0) continue
      if (b.preset === 'flare') fuel += b.power * envelope(local / b.dur) * Math.exp(-((d / 11) ** 2))
      else {
        const rough = 0.75 + 0.5 * noise(s * 0.05 + b.s0, 7)
        const where = b.preset === 'blaze' ? top : 0.55 + 0.45 * top
        fuel += b.power * where * envelope(local / (b.dur * rough))
      }
    }
    f.fuel[i] = Math.min(1.6, fuel)
    // Coals glow and cool in patches rather than as one even line
    const patch = noise(s * 0.11, 3)
    const shimmer = f.reduced ? 0.5 : noise(s * 0.06 + 9, time * 1.1)
    const hold = f.heat * (0.32 + 0.38 * f.heat + 0.3 * shimmer * f.heat) * (0.55 + 0.45 * clamp01(0.5 - f.ny[i]! * 0.5))
    f.coal[i] = Math.max(f.coal[i]! * Math.exp(-dt * (1.5 + 2.2 * patch)), hold, Math.min(1, fuel * 1.15))
  }
}

/** Is anything left to show on this outline? */
function burning(f: Fire) {
  if (f.level > 0 || f.heat > 0 || f.burns.length) return true
  for (let i = 0; i < f.n; i++) if (f.coal[i]! > 0.03) return true
  return false
}

/** The glowing outline in one seamless stroke: a conic gradient carries the temperature round it */
function strokeCoals(ctx: CanvasRenderingContext2D, f: Fire, passes: [width: number, alpha: number][]) {
  const { g } = f
  const cx = g.w / 2
  const cy = g.h / 2
  const grad = ctx.createConicGradient(-Math.PI / 2, g.ox + cx, g.oy + cy)
  const { coals } = f.look
  const every = Math.max(1, Math.round(5 / f.step))
  let first = 0
  let best = Infinity
  for (let i = 0; i < f.n; i += every) {
    const at = ((Math.atan2(f.y[i]! - cy, f.x[i]! - cx) + Math.PI / 2 + TAU) % TAU) / TAU
    if (at < best) {
      best = at
      first = i
    }
    grad.addColorStop(at, coals[Math.round(clamp01(f.coal[i]!) * COAL_STEPS)]!)
  }
  const seam = coals[Math.round(clamp01(f.coal[first]!) * COAL_STEPS)]!
  grad.addColorStop(0, seam)
  grad.addColorStop(1, seam)
  ctx.strokeStyle = grad
  for (const [width, alpha] of passes) {
    ctx.globalAlpha = alpha
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.roundRect(g.ox, g.oy, g.w, g.h, g.radius)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

/** Everything that depends on the palette, built once per colour */
interface Look {
  stops: Rgb[]
  coals: string[]
  /** Core, body, edge, tip and root colours for the shader, 0–1 */
  shades: Float32Array
  sprite: HTMLCanvasElement
}

interface Mote {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
  phase: number
  look: Look
}

const FIRE_DARK = ['#fff3cf', '#ffc658', '#ff8f1f', '#f75c12', '#cf2f0c', '#6e1208'].map(hex)
const FIRE_LIGHT = ['#ffd23a', '#ffb014', '#fd820c', '#f2560d', '#d8350f', '#b3230f'].map(hex)
/** Flames burn blue where they leave the edge, like gas */
const ROOT_DARK = hex('#2f6bff')
const ROOT_LIGHT = hex('#3f8cff')

const MAX_MOTES = 90
/** Texels round the outline; a power of two so the texture can wrap */
const RING = 256
/** Upper bound on shaded pixels per frame */
const MAX_PIXELS = 1_100_000

function buildLook(tint: Rgb | undefined, dark: boolean): Look {
  let stops: Rgb[]
  let root = dark ? ROOT_DARK : ROOT_LIGHT
  if (!tint) stops = dark ? FIRE_DARK : FIRE_LIGHT
  else {
    root = dark ? mix({ r: tint.b, g: tint.g * 0.6, b: Math.max(tint.r, tint.b) }, tint, 0.35) : mix(tint, BLACK, 0.3)
    stops = dark
      ? [mix(tint, WHITE, 0.9), mix(tint, WHITE, 0.55), mix(tint, WHITE, 0.15), tint, mix(tint, BLACK, 0.3), mix(tint, BLACK, 0.65)]
      : [mix(tint, WHITE, 0.45), mix(tint, WHITE, 0.2), tint, mix(tint, BLACK, 0.08), mix(tint, BLACK, 0.2), mix(tint, BLACK, 0.35)]
  }
  const shades = new Float32Array(15)
  for (const [i, c] of [stops[0]!, stops[1]!, stops[2]!, stops[4]!, root].entries()) shades.set([c.r / 255, c.g / 255, c.b / 255], i * 3)
  return { stops, coals: coalStyles([mix(root, WHITE, dark ? 0.6 : 0.1), mix(stops[1]!, WHITE, dark ? 0.3 : 0), stops[2]!, stops[3]!, stops[4]!, stops[5]!]), shades, sprite: softSprite(stops[2]!, [[0, 1], [0.2, 0.45], [0.5, 0.12], [1, 0]]) }
}

const VERTEX = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }'

const FRAGMENT = `
precision highp float;
uniform vec2 uSize;
uniform float uScale;
uniform vec4 uRect;
uniform float uRadius;
uniform float uPerimeter;
uniform float uTime;
uniform float uDark;
uniform vec3 uShade[5];
uniform sampler2D uRing;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0., a = .5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
    a *= .5;
  }
  return v / .9375;
}

// Arc length of the outline point nearest to p, matching the ring texture
float arcAt(vec2 p, vec2 hs, float r) {
  vec2 q = abs(p) - hs + r;
  float arc = 1.5707963 * r;
  float w = 2. * (hs.x - r), h = 2. * (hs.y - r);
  if (q.x > 0. && q.y > 0.) {
    vec2 c = p - sign(p) * (hs - r);
    float a = atan(c.y, c.x) + 1.5707963;
    if (p.x > 0. && p.y < 0.) return w + a * r;
    if (p.x > 0.) return w + h + a * r;
    if (p.y > 0.) return 2. * w + h + a * r;
    return 2. * w + 2. * h + (a < 0. ? a + 6.2831853 : a) * r;
  }
  if (q.y > q.x) return p.y < 0. ? clamp(p.x + hs.x - r, 0., w) : w + 2. * arc + h + clamp(hs.x - r - p.x, 0., w);
  return p.x > 0. ? w + arc + clamp(p.y + hs.y - r, 0., h) : 2. * w + 3. * arc + h + clamp(hs.y - r - p.y, 0., h);
}

// One sheet of flame: x = body, y = bright filaments
vec2 sheet(vec2 p, float y, float seed, float size, float speed) {
  vec2 n = vec2(p.x * .042, p.y * .017 + uTime * speed) * size + seed;
  float bend = fbm(n * .8 + vec2(0., uTime * .35));
  n.x += (bend - .5) * (1.1 + 1.7 * y);
  float a = fbm(n + bend * .6);
  float ridge = 1. - abs(2. * noise(n * 1.7 + bend * 2.2) - 1.);
  // Tongues stand on the edge and thin out into points
  a = smoothstep(.22, .78, a);
  float body = smoothstep(0., .34, 1.12 - y - (1. - a) * (.15 + 1.5 * y));
  return vec2(body, pow(ridge, 6.) * body);
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uSize.y * uScale - gl_FragCoord.y) / uScale;
  vec2 hs = uRect.zw * .5;
  vec2 p = px - uRect.xy - hs;
  float r = max(uRadius, .01);
  vec2 q = abs(p) - hs + r;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;

  // Flames lean in as they rise, so look up the fuel a little further out
  float above = max(0., -p.y - hs.y);
  vec2 from = vec2(p.x * (1. + above * .0022) + (noise(vec2(p.x * .03, px.y * .02 + uTime * 1.7)) - .5) * above * .35, p.y);
  float s = arcAt(from, hs, r) / uPerimeter;
  // r: fuel now, g: fuel a moment ago, b: steam. The tips follow late, so dying flames lift off the edge
  vec3 ring = texture2D(uRing, vec2(s, .5)).rgb * vec3(2., 2., 1.);

  // Distance from the edge a flame here has travelled: long upwards, short sideways and below
  float side = abs(p.x) - hs.x;
  float bulge = max(0., side + r);
  float topEdge = -hs.y + r - (side < 0. ? sqrt(max(0., r * r - bulge * bulge)) : 0.);
  float dist = max(0., d) * .75;
  if (p.y < topEdge && p.y < 0.) dist = length(vec2(max(0., side) * .75, (topEdge - p.y) * .17));
  float fuel = mix(ring.r, ring.g, smoothstep(0., .55, dist / 10.));
  float reach = 11.5 * pow(fuel, .55) + .001;
  float y = dist / reach;

  vec3 col = vec3(0.);
  float alpha = 0.;
  float outside = smoothstep(-1.2, .6, d);
  float top = smoothstep(2., 22., px.y);

  if (fuel > .01 && y < 1.6 && outside > 0.) {
    vec2 back = sheet(p, y * .86, 3.1, .8, 1.05);
    vec2 front = sheet(p + vec2(17., 0.), y, 11.7, 1.35, 1.65);
    float lit = smoothstep(0., .25, fuel) * outside * top;
    float heat = clamp(1. - y, 0., 1.);
    float root = exp(-y * y * 26.);
    vec3 warmBack = mix(uShade[3], uShade[2], smoothstep(.1, .8, heat * back.x));
    vec3 warmFront = mix(uShade[2], uShade[1], smoothstep(.25, .9, heat * front.x));
    if (uDark > .5) {
      col += warmBack * back.x * (.05 + .62 * heat) * .9;
      col += warmFront * front.x * (.12 + .55 * heat * heat);
      col += mix(uShade[2], uShade[0], heat) * (front.y * .95 + back.y * .4) * (.25 + heat);
      col = mix(col, uShade[4] * (.45 + .5 * back.x + .7 * front.y), root * .9);
      col *= lit;
      alpha = max(col.r, max(col.g, col.b));
    } else {
      warmBack = mix(warmBack, uShade[2], .55);
      float a1 = back.x * smoothstep(0., .45, heat) * .8;
      float a2 = front.x * (.2 + .8 * smoothstep(0., .5, heat));
      col = warmBack * a1;
      col = col * (1. - a2) + warmFront * a2;
      float a3 = clamp(front.y * 1.1, 0., 1.) * heat;
      alpha = 1. - (1. - a1) * (1. - a2) * (1. - a3);
      col = col * (1. - a3) + uShade[0] * a3;
      // Blue and orange turn grey when mixed on white, so the flame goes clear between them
      float clear = 1. - .92 * exp(-y * y * 45.);
      col *= clear;
      alpha *= clear;
      float blue = exp(-y * y * 70.) * .7 * (.55 + .45 * back.x);
      col = col * (1. - blue) + uShade[4] * blue;
      alpha = alpha * (1. - blue) + blue;
      col *= lit;
      alpha *= lit;
    }
  }

  // Light spilling off the flames, onto the element as well
  float spill = max(ring.r, ring.g * .6) * exp(-abs(d) / (d > 0. ? 15. : 8.)) * top;
  col += uShade[2] * spill * (uDark > .5 ? .2 : .1);
  alpha += spill * (uDark > .5 ? .2 : .1);

  if (ring.b > .004 && outside > 0.) {
    float rise = above / 62.;
    vec2 n = vec2(p.x * .028, p.y * .024 + uTime * .55);
    float m = fbm(n + fbm(n * 1.6 + 4.) * 1.3);
    float steam = ring.b * smoothstep(.32, .8, m + .22 - rise * .45) * smoothstep(1.15, .1, rise) * outside * top
      * smoothstep(12. + above * .3, -14., side) * step(p.y, 0.);
    vec3 grey = uDark > .5 ? vec3(.62, .6, .6) : vec3(.4, .38, .38);
    float a = steam * (uDark > .5 ? .5 : .42);
    col = col * (1. - a) + grey * a;
    alpha = alpha * (1. - a) + a;
  }
  alpha = clamp(alpha, 0., 1.);
  gl_FragColor = vec4(min(col, vec3(alpha)), alpha);
}`

interface Uniforms {
  size: WebGLUniformLocation | null
  scale: WebGLUniformLocation | null
  rect: WebGLUniformLocation | null
  radius: WebGLUniformLocation | null
  perimeter: WebGLUniformLocation | null
  time: WebGLUniformLocation | null
  dark: WebGLUniformLocation | null
  shade: WebGLUniformLocation | null
}

interface Painter {
  canvas: HTMLCanvasElement
  gl: WebGLRenderingContext
  u: Uniforms
}

// Browsers allow only a few WebGL contexts per page, so every fire shares one and copies its picture over
let painter: Painter | null | undefined
let mounted = 0
let running = 0

function createPainter(): Painter | null {
  const cv = document.createElement('canvas')
  const gl = cv.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true })
  if (!gl) return null
  const program = gl.createProgram()!
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const at = gl.getAttribLocation(program, 'a')
  gl.enableVertexAttribArray(at)
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.disable(gl.BLEND)
  const find = (name: string) => gl.getUniformLocation(program, name)
  return {
    canvas: cv,
    gl,
    u: { size: find('uSize'), scale: find('uScale'), rect: find('uRect'), radius: find('uRadius'), perimeter: find('uPerimeter'), time: find('uTime'), dark: find('uDark'), shade: find('uShade') },
  }
}

function getPainter() {
  if (painter?.gl.isContextLost()) painter = undefined
  if (painter === undefined) painter = createPainter()
  return painter
}

/** What the shader needs of one outline besides its fuel */
interface Ring {
  now: Float32Array
  late: Float32Array
  steam: Float32Array
  texels: Uint8Array
}

/**
 * Shader flames, embers and steam on `canvas` around `target` (or another element under it).
 * The canvas overlays the target and should leave room around it, most of all above, for the flames.
 */
export function useFireEmbersOpus2(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FireOptions> = {},
) {
  const active = ref(false)
  const fires: Fire[] = []
  const looks = new Map<string, Look>()
  const rings = new WeakMap<Fire, Ring>()
  const motes: Mote[] = []
  const pool: Mote[] = []
  let dark = true
  let raf = 0
  let last = 0
  let time = Math.random() * 40
  let counted = false

  onMounted(() => {
    mounted++
  })
  onBeforeUnmount(() => {
    if (--mounted > 0 || !painter) return
    painter.gl.getExtension('WEBGL_lose_context')?.loseContext()
    painter = undefined
  })

  function clear() {
    pool.push(...motes)
    motes.length = 0
    if (!counted) return
    counted = false
    // The last fire to go out also releases the shared picture
    if (--running === 0 && painter) painter.canvas.width = painter.canvas.height = 1
  }

  function ringFor(f: Fire) {
    let r = rings.get(f)
    if (!r || r.late.length !== f.n) {
      r = { now: new Float32Array(f.n), late: new Float32Array(f.n), steam: new Float32Array(f.n), texels: new Uint8Array(RING * 4) }
      rings.set(f, r)
    }
    return r
  }

  function mote(look: Look, x: number, y: number, vx: number, vy: number, life = rand(0.8, 1.7)) {
    if (motes.length >= MAX_MOTES) return
    const m = pool.pop() ?? { x, y, vx, vy, age: 0, life, size: 1, phase: 0, look }
    m.x = x
    m.y = y
    m.vx = vx
    m.vy = vy
    m.age = 0
    m.life = life
    m.size = rand(0.6, 1.25)
    m.phase = rand(0, TAU)
    m.look = look
    motes.push(m)
  }

  function kindle(f: Fire, preset: FirePreset, s0: number, intensity: number) {
    const b = f.burns[f.burns.length - 1]!
    if (preset === 'flare') {
      b.power *= 1.55
      b.dur = 0.62
      const p = edgeAt(f.g, s0)
      for (let i = 0; i < Math.round(9 * intensity); i++) mote(f.look, f.g.ox + p.x + rand(-6, 6), f.g.oy + p.y - 3, rand(-70, 70), -rand(120, 260), rand(0.5, 1))
    }
    else if (preset === 'blaze') b.dur = 1.5
  }

  function douse(f: Fire, intensity: number) {
    const { steam } = ringFor(f)
    for (let i = 0; i < f.n; i++) {
      if (f.ny[i]! < -0.3) steam[i] = Math.min(1, 0.55 + 0.45 * intensity) * (0.7 + 0.3 * Math.random())
    }
    for (let i = 0; i < 5 * intensity; i++) mote(f.look, f.g.ox + rand(0, f.g.w), f.g.oy - 2, rand(-25, 25), -rand(30, 80), rand(0.4, 0.8))
  }

  /** Runs the shader for one outline and copies the picture onto the overlay */
  function paint(ctx: CanvasRenderingContext2D, f: Fire, dt: number, w: number, h: number) {
    const ring = ringFor(f)
    let most = 0
    for (let i = 0; i < f.n; i++) {
      // Fuel gathers in drifting clumps, each the foot of a group of tongues
      const fuel = f.fuel[i]! * (0.4 + 0.85 * smooth(0.2, 0.75, noise(i * f.step * 0.045 + time * 0.5, time * 1.6)))
      ring.now[i] = fuel
      const late = ring.late[i]!
      ring.late[i] = late + (fuel - late) * (1 - Math.exp(-dt * (fuel > late ? 9 : 4.5)))
      ring.steam[i] = ring.steam[i]! * Math.exp(-dt * 1.9)
      most = Math.max(most, fuel, ring.late[i]!, ring.steam[i]!)
    }
    if (most < 0.012) return false
    const paintbox = getPainter()
    if (!paintbox) return false
    if (!counted) {
      counted = true
      running++
    }
    for (let i = 0; i < RING; i++) {
      const at = (i / RING) * f.n
      const a = Math.floor(at)
      const b = (a + 1) % f.n
      const t = at - a
      const { texels } = ring
      texels[i * 4] = Math.min(255, (ring.now[a]! + (ring.now[b]! - ring.now[a]!) * t) * 127.5)
      texels[i * 4 + 1] = Math.min(255, (ring.late[a]! + (ring.late[b]! - ring.late[a]!) * t) * 127.5)
      texels[i * 4 + 2] = Math.min(255, (ring.steam[a]! + (ring.steam[b]! - ring.steam[a]!) * t) * 255)
    }
    const { gl, u, canvas: cv } = paintbox
    const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (w * h)))
    const pw = Math.ceil(w * scale)
    const ph = Math.ceil(h * scale)
    if (cv.width < pw) cv.width = pw
    if (cv.height < ph) cv.height = ph
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.viewport(0, 0, pw, ph)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, RING, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, ring.texels)
    gl.uniform2f(u.size, ph ? pw / scale : w, ph / scale)
    gl.uniform1f(u.scale, scale)
    gl.uniform4f(u.rect, f.g.ox, f.g.oy, f.g.w, f.g.h)
    gl.uniform1f(u.radius, f.g.radius)
    gl.uniform1f(u.perimeter, f.g.perimeter)
    gl.uniform1f(u.time, time)
    gl.uniform1f(u.dark, dark ? 1 : 0)
    gl.uniform3fv(u.shade, f.look.shades)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    ctx.drawImage(cv, 0, cv.height - ph, pw, ph, 0, 0, pw / scale, ph / scale)
    return true
  }

  function drawMotes(ctx: CanvasRenderingContext2D, dt: number) {
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i]!
      m.age += dt
      if (m.age > m.life) {
        motes[i] = motes[motes.length - 1]!
        motes.pop()
        pool.push(m)
        continue
      }
      const lf = m.age / m.life
      const k = 1 - Math.exp(-dt * 2.4)
      m.vx += ((noise(m.x * 0.03, m.y * 0.03 + time) - 0.5) * 150 + Math.sin(time * 4 + m.phase) * 14 - m.vx) * k
      m.vy += (-62 * (1 - 0.5 * lf) - m.vy) * k
      m.x += m.vx * dt
      m.y += m.vy * dt
      const a = Math.min(1, lf / 0.08) * (1 - lf * lf) * (0.7 + 0.3 * Math.sin(m.age * 19 + m.phase))
      const r = m.size * (dark ? 5.5 : 3.5)
      ctx.globalAlpha = a * (dark ? 0.65 : 0.3)
      ctx.drawImage(m.look.sprite, m.x - r, m.y - r, r * 2, r * 2)
      ctx.globalAlpha = a
      ctx.fillStyle = rgba(rampColor(m.look.stops, dark ? lf * 0.55 : 0.35 + lf * 0.4), 1)
      ctx.beginPath()
      ctx.arc(m.x, m.y, m.size * 0.7, 0, TAU)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  function draw(ctx: CanvasRenderingContext2D, dt: number, w: number, h: number) {
    let alive = false
    for (const f of fires) {
      ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
      strokeCoals(ctx, f, dark ? [[15, 0.04], [10, 0.05], [6, 0.09], [3.2, 0.2], [1.4, 0.95]] : [[8, 0.07], [4.5, 0.12], [1.6, 0.95]])
      if (f.reduced) continue
      if (paint(ctx, f, dt, w, h)) alive = true
      for (let i = 0; i < f.n; i++) {
        if (Math.random() < f.fuel[i]! * f.step * dt * 0.085 * clamp01(0.3 - f.ny[i]!)) {
          mote(f.look, f.g.ox + f.x[i]!, f.g.oy + f.y[i]! - 4, rand(-20, 20), -rand(50, 150))
        }
      }
      if (Math.random() < dt * f.heat * 4) mote(f.look, f.g.ox + rand(f.g.radius / 2, f.g.w - f.g.radius / 2), f.g.oy - 2, rand(-8, 8), -rand(20, 60))
    }
    drawMotes(ctx, dt)
    return alive || motes.length > 0
  }

  function sizeCanvas(cv: HTMLCanvasElement) {
    const host = cv.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const cw = Math.round(host.width * dpr)
    const ch = Math.round(host.height * dpr)
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw
      cv.height = ch
    }
    return host
  }

  function measure(el: HTMLElement, host: DOMRect): Geometry {
    const rect = el.getBoundingClientRect()
    const w = rect.width
    const h = rect.height
    const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2)
    const perimeter = 2 * (w + h - 4 * radius) + 2 * Math.PI * radius
    return { w, h, radius, perimeter, ox: rect.left - host.left, oy: rect.top - host.top }
  }

  function lookFor(host: Element, css: string) {
    dark = isDark(host)
    const key = `${css}|${dark}`
    let look = looks.get(key)
    if (!look) {
      look = buildLook(css ? resolveColor(host, css) : undefined, dark)
      looks.set(key, look)
    }
    return look
  }

  function fireFor(cv: HTMLCanvasElement, el: HTMLElement, css: string): Fire {
    const look = lookFor(cv.parentElement ?? el, css)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    let f = fires.find(o => o.el === el && o.css === css)
    if (!f) {
      const none = new Float32Array(0)
      f = { el, css, look, g: measure(el, cv.getBoundingClientRect()), n: 0, step: 1, x: none, y: none, nx: none, ny: none, fuel: none, coal: none, burns: [], level: 0, heat: 0, reduced }
      sampleOutline(f)
      fires.push(f)
    }
    f.look = look
    f.reduced = reduced
    return f
  }

  /** Follows the element's layout while it burns */
  function track(f: Fire, host: DOMRect) {
    const g = measure(f.el, host)
    const same = g.w === f.g.w && g.h === f.g.h && g.radius === f.g.radius
    f.g = g
    if (!same) sampleOutline(f)
  }

  function tick(now: number) {
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    const dt = Math.min(0.04, (now - last) / 1000 || 0.016)
    last = now
    time += dt
    const host = sizeCanvas(cv)
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i]!
      track(f, host)
      burnOutline(f, dt, time)
      if (!burning(f)) fires.splice(i, 1)
    }
    const dpr = cv.width / Math.max(1, host.width)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.clearRect(0, 0, cv.width, cv.height)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    if (draw(ctx, dt, host.width, host.height) || fires.length) raf = requestAnimationFrame(tick)
    else stop()
  }

  function run() {
    active.value = true
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    fires.length = 0
    clear()
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  /**
   * Fires an effect. `origin` is in client coordinates: blaze and flare start above it on the top edge,
   * ignite from the nearest point on the outline. Without one they start from the middle of the top edge.
   */
  function trigger(origin?: FireOrigin, burst: FireBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    const opts = toValue(options)
    const preset = burst.preset ?? 'blaze'
    const intensity = Math.max(0, Math.min(2, burst.intensity ?? opts.intensity ?? 1))
    if (!intensity) return
    const f = fireFor(cv, el, burst.color ?? opts.color ?? '')
    const host = cv.getBoundingClientRect()
    track(f, host)
    const { g } = f
    const x = origin ? origin.x - host.left - g.ox : g.w / 2
    const y = origin ? origin.y - host.top - g.oy : 0
    const onTop = Math.max(0, Math.min(g.w - 2 * g.radius, x - g.radius))

    if (f.reduced) f.coal.fill(preset === 'douse' ? 0.4 : 0.62)
    else if (preset === 'douse') {
      for (const o of fires) if (o.el === el) o.burns.length = 0
      for (let i = 0; i < f.n; i++) f.coal[i] = Math.max(f.coal[i]!, 0.62)
      douse(f, intensity)
    }
    else {
      const power = 0.55 + 0.45 * intensity
      const s0 = preset === 'ignite' && origin ? nearestEdge(g, x, y) : onTop
      f.burns.push({
        preset, s0, power, age: 0,
        dur: preset === 'blaze' ? 1.25 : preset === 'ignite' ? 0.85 : 0.42,
        speed: preset === 'blaze' ? 650 : preset === 'ignite' ? Math.max(240, g.perimeter / 2 / 0.5) : 400,
      })
      if (f.burns.length > 6) f.burns.shift()
      kindle(f, preset, s0, intensity)
    }
    run()
  }

  /**
   * Holds a continuous fire on the outline: 0 puts it out, 1 burns hardest. Low levels are a glowing edge
   * with the odd ember; from about a third small flames rise along the top. Reduced motion keeps only the glow.
   */
  function setSmoulder(level: number, opts: Pick<FireBurst, 'color' | 'target'> = {}) {
    const cv = canvas.value
    const el = opts.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    const css = opts.color ?? toValue(options).color ?? ''
    for (const f of fires) f.level = 0
    if (level <= 0) return
    fireFor(cv, el, css).level = Math.min(1, level)
    run()
  }

  onBeforeUnmount(stop)

  return { trigger, setSmoulder, stop, active }
}
