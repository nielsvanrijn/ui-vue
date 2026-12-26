import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

export interface WaterSplashOptions {
  /** Any CSS colour, `var(--ui-info)` included */
  color?: string
  /** Scales the amount of water, 0–2 */
  intensity?: number
}

export interface WaterSplashOrigin {
  x: number
  y: number
}

/**
 * - `splash`: jets of liquid light shoot up in a crown, stretch, pinch into drops and fall back
 * - `drip`: a film of light gathers on the outline, runs down and stretches off the bottom in drops
 * - `ripple`: soft swells of light spread from the origin and melt into each other
 * - `rain`: a short shower that splats into a glowing film on the element's top edge
 */
export type WaterSplashPreset = 'splash' | 'drip' | 'ripple' | 'rain'

export interface WaterSplashBurst {
  preset?: WaterSplashPreset
  /** Colour for this burst only; defaults to the options' colour */
  color?: string
  /** Another element under the same canvas to draw around; defaults to the composable's target */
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

const WHITE: Rgb = { r: 255, g: 255, b: 255 }
const BLACK: Rgb = { r: 0, g: 0, b: 0 }

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
const rgba = (c: Rgb, a = 1) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${clamp(a)})`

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

const EDGE: EdgePoint = { x: 0, y: 0, nx: 0, ny: 0 }

function setEdge(x: number, y: number, nx: number, ny: number) {
  EDGE.x = x
  EDGE.y = y
  EDGE.nx = nx
  EDGE.ny = ny
  return EDGE
}

function corner(cx: number, cy: number, r: number, a: number) {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return setEdge(cx + c * r, cy + s * r, c, s)
}

/**
 * Point and outward normal at arc length `s` along a rounded rect, clockwise from the top-left.
 * Returns one shared object, overwritten by the next call.
 */
function edgeAt(g: Geometry, s: number): EdgePoint {
  const { w, h, radius: r } = g
  const top = w - 2 * r
  const side = h - 2 * r
  const arc = (Math.PI / 2) * r
  const q = Math.PI / 2
  let d = ((s % g.perimeter) + g.perimeter) % g.perimeter
  if (d <= top) return setEdge(r + d, 0, 0, -1)
  d -= top
  if (d < arc) return corner(w - r, r, r, d / r - q)
  d -= arc
  if (d <= side) return setEdge(w, r + d, 1, 0)
  d -= side
  if (d < arc) return corner(w - r, h - r, r, d / r)
  d -= arc
  if (d <= top) return setEdge(w - r - d, h, 0, 1)
  d -= top
  if (d < arc) return corner(r, h - r, r, d / r + q)
  d -= arc
  if (d <= side) return setEdge(0, h - r - d, -1, 0)
  d -= side
  return r ? corner(r, r, r, d / r + Math.PI) : setEdge(0, 0, 0, -1)
}

/** Arc length of the outline point nearest to (x, y), in element coordinates */
function nearestEdge(g: Geometry, x: number, y: number) {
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

/** Height of the top edge at x (element coordinates), following the corner radius */
function topAt(g: Geometry, x: number) {
  const r = g.radius
  const d = x < r ? r - x : x > g.w - r ? x - (g.w - r) : 0
  return d ? r - Math.sqrt(Math.max(0, r * r - d * d)) : 0
}

interface Blob {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  /** Brightness: above 1 burns white, below 0.5 is only haze */
  heat: number
  /** Negative while waiting to start */
  age: number
  life: number
  drag: number
  gravity: number
  /** Canvas y where it lands on the host, NaN for none */
  floor: number
  host: Geometry | undefined
  /** Splats into smaller blobs when it lands */
  burst: boolean
  /** The next blob of its jet, joined by a thread until they are `snap` px apart */
  link: Blob | undefined
  snap: number
}

/** Water clinging to the outline */
interface Bead {
  g: Geometry
  s: number
  dir: 1 | -1 | 0
  v: number
  r: number
  age: number
  life: number
  /** Time spent gathering at the bottom edge, -1 while still running */
  hang: number
}

/** A wet sheet all round the outline that drains away */
interface Film { g: Geometry, age: number, life: number, seed: number }

interface Swell { x: number, y: number, radius: number, flat: number, width: number, heat: number, age: number, life: number, seed: number }
interface Shower { g: Geometry, age: number, life: number, rate: number, carry: number }
interface Sheen { g: Geometry, age: number, life: number, paint: Paint }

type Paint = Uint32Array<ArrayBuffer>

const STEP = 1 / 120
const GRAVITY = 900
const MAX_BLOBS = 420
/** Seconds a thread can last */
const THREAD = 0.34
const MAX_BEADS = 90
/** Upper bound on field cells, which keeps large elements cheap */
const MAX_CELLS = 170_000
const LUT = 1024
/** Field value at the end of the colour ramp */
const LUT_MAX = 2.4

function keep<T>(list: T[], alive: (item: T) => boolean) {
  let n = 0
  for (const item of list) if (alive(item)) list[n++] = item
  list.length = n
}

/**
 * Draws water as liquid light on `canvas` around `target` (or another element under it). Every bit of
 * water adds to one brightness field, which a colour ramp turns into haze, body and white-hot core, so
 * neighbouring blobs melt together. The canvas has one ramp: the latest trigger's colour.
 */
export function useWaterSplashOpus2(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<WaterSplashOptions> = {},
) {
  const active = ref(false)
  let dark = true
  let dpr = 1
  let cw = 0
  let ch = 0
  let raf = 0
  let last = 0
  let clock = 0
  const blobs: Blob[] = []
  const beads: Bead[] = []
  const films: Film[] = []
  const swells: Swell[] = []
  const showers: Shower[] = []
  const sheens: Sheen[] = []

  let gw = 0
  let gh = 0
  /** Field cells per CSS px */
  let cell = 1
  let field = new Float32Array(0)
  /** Afterglow: what the field leaves behind, spreading and fading */
  let wake = new Float32Array(0)
  let next = new Float32Array(0)
  let ramp: Paint | undefined
  let image: ImageData | undefined
  let pixels: Uint32Array | undefined
  let layer: HTMLCanvasElement | undefined
  /** Tiny copy of the layer, scaled back up as bloom */
  let bloom: HTMLCanvasElement | undefined
  /** Seconds left for the wake to fade once all water is gone */
  let afterglow = 0

  function clear() {
    for (const list of [blobs, beads, films, swells, showers, sheens]) list.length = 0
    clock = afterglow = 0
    gw = gh = 0
    field = wake = next = new Float32Array(0)
    image = pixels = layer = bloom = undefined
  }

  /** The colour ramp from haze through the body to the hot core, as RGBA pixels */
  function paintOf(c: Rgb): Paint {
    const stops: [number, Rgb, number][] = dark
      ? [
          [0, c, 0],
          [0.1, c, 0.04],
          [0.3, c, 0.22],
          [0.5, c, 0.7],
          [0.74, mix(c, WHITE, 0.22), 0.96],
          [1, mix(c, WHITE, 0.72), 1],
          [1.25, mix(c, WHITE, 0.94), 1],
          [LUT_MAX, WHITE, 1],
        ]
      : [
          [0, c, 0],
          [0.14, c, 0.05],
          [0.36, c, 0.24],
          [0.54, c, 0.72],
          [0.8, mix(c, BLACK, 0.08), 0.95],
          [1.3, mix(c, BLACK, 0.26), 1],
          [LUT_MAX, mix(c, BLACK, 0.4), 1],
        ]
    const lut = new Uint32Array(LUT)
    const bytes = new Uint8ClampedArray(lut.buffer)
    let j = 0
    for (let i = 0; i < LUT; i++) {
      const v = (i / (LUT - 1)) * LUT_MAX
      while (j < stops.length - 2 && v > stops[j + 1]![0]) j++
      const [v0, c0, a0] = stops[j]!
      const [v1, c1, a1] = stops[j + 1]!
      const t = clamp((v - v0) / (v1 - v0))
      const k = mix(c0, c1, t)
      bytes[i * 4] = k.r
      bytes[i * 4 + 1] = k.g
      bytes[i * 4 + 2] = k.b
      bytes[i * 4 + 3] = (a0 + (a1 - a0) * t) * 255
    }
    return lut
  }

  function sizeField() {
    cell = Math.min(dpr, 2, Math.sqrt(MAX_CELLS / Math.max(1, cw * ch)))
    const w = Math.max(1, Math.round(cw * cell))
    const h = Math.max(1, Math.round(ch * cell))
    if (w === gw && h === gh && layer) return
    gw = w
    gh = h
    field = new Float32Array(w * h)
    wake = new Float32Array(w * h)
    next = new Float32Array(w * h)
    image = new ImageData(w, h)
    pixels = new Uint32Array(image.data.buffer)
    layer = document.createElement('canvas')
    layer.width = w
    layer.height = h
    bloom = document.createElement('canvas')
    bloom.width = Math.max(1, Math.round(cw / 7))
    bloom.height = Math.max(1, Math.round(ch / 7))
  }

  /**
   * Adds a soft tapered stroke to the field, from radius `ra` and heat `ha` at one end to `rb` and `hb`
   * at the other. The radii are roughly the visible ones. `chain` is for the links of
   * a longer line: they overlap without adding up, so the joints do not show as beads.
   */
  function stroke(ax: number, ay: number, ra: number, ha: number, bx: number, by: number, rb: number, hb: number, chain = false) {
    const fade = clamp(Math.min(ax, cw - ax, ay, ch - ay) / 16)
    if (fade <= 0) return
    // Never thinner than the grid can carry
    const r0 = Math.max(1.5, ra * 1.9 * cell)
    const r1 = Math.max(1.5, rb * 1.9 * cell)
    const reach = Math.max(r0, r1)
    const x = ax * cell
    const y = ay * cell
    const dx = bx * cell - x
    const dy = by * cell - y
    const len = dx * dx + dy * dy
    const x0 = Math.max(0, Math.ceil(Math.min(x, x + dx) - reach))
    const x1 = Math.min(gw - 1, Math.floor(Math.max(x, x + dx) + reach))
    const y0 = Math.max(0, Math.ceil(Math.min(y, y + dy) - reach))
    const y1 = Math.min(gh - 1, Math.floor(Math.max(y, y + dy) + reach))
    for (let j = y0; j <= y1; j++) {
      const py = j - y
      let i = j * gw + x0
      for (let k = x0; k <= x1; k++, i++) {
        const px = k - x
        let t = len ? (px * dx + py * dy) / len : 0
        t = t < 0 ? 0 : t > 1 ? 1 : t
        const ex = px - dx * t
        const ey = py - dy * t
        const rr = r0 + (r1 - r0) * t
        const q = 1 - (ex * ex + ey * ey) / (rr * rr)
        if (q <= 0) continue
        const v = (ha + (hb - ha) * t) * fade * q * q
        field[i] = chain ? Math.max(field[i]!, v * v) : field[i]! + v * v
      }
    }
  }

  const splat = (x: number, y: number, r: number, heat: number) => stroke(x, y, r, heat, x, y, r, heat)

  function blob(x: number, y: number, vx: number, vy: number, r: number, heat: number, life: number, o: Partial<Blob> = {}) {
    if (blobs.length >= MAX_BLOBS) return
    const b: Blob = { x, y, vx, vy, r, heat, life, age: 0, drag: 0.6, gravity: 1, floor: NaN, host: undefined, burst: false, link: undefined, snap: 0, ...o }
    blobs.push(b)
    return b
  }

  function bead(g: Geometry, s: number, r: number, life: number, dir: Bead['dir'] = 0, delay = 0) {
    if (beads.length < MAX_BEADS) beads.push({ g, s, dir, v: dir ? rand(60, 110) : 0, r, age: -delay, life, hang: -1 })
  }

  function spawn(preset: WaterSplashPreset, g: Geometry, x: number, y: number, at: boolean, paint: Paint, k: number) {
    ramp = paint
    sizeField()
    if (preset === 'rain') showers.push({ g, age: 0, life: 0.5 + 0.35 * k, rate: 30 + 34 * k, carry: 0 })
    else if (preset === 'ripple') spawnRipple(g, x, y, k)
    else if (preset === 'drip') spawnDrip(g, at ? (x - g.ox) / g.w : 0.5, k)
    else spawnSplash(g, x, y, k)
  }

  /**
   * One jet: a string of blobs along nearly the same path, fast tip and slow tail, joined by threads.
   * As it stretches the threads thin and snap at different lengths, which leaves uneven drops.
   */
  function jet(x: number, y: number, a: number, v: number, size: number, n: number, delay: number, o: Partial<Blob>) {
    const curl = rand(-0.16, 0.16)
    let tail: Blob | undefined
    for (let i = 0; i < n; i++) {
      const t = clamp((i + (i && i < n - 1 ? rand(-0.35, 0.35) : 0)) / (n - 1))
      const speed = v * (0.3 + 0.7 * t)
      const b = a + curl * t * t
      const lump = i === n - 1 ? 1.35 : rand(0.45, 1.05)
      tail = blob(x, y, Math.cos(b) * speed, Math.sin(b) * speed, size * lump, 0.95 + 0.4 * t, rand(0.7, 1), { age: -delay, link: tail, snap: rand(9, 22), ...o })
    }
  }

  function spawnSplash(g: Geometry, x: number, y: number, k: number) {
    const land = { floor: g.oy + g.h, host: g }
    const cap = Math.sqrt(2 * GRAVITY * Math.max(8, y - 12))
    const n = Math.max(5, Math.round(8 * k))
    for (let i = 0; i < n; i++) {
      const lean = ((i + 0.5) / n) * 2 - 1 + rand(-0.13, 0.13)
      const v = Math.min(cap, rand(210, 400) * (1 - 0.18 * Math.abs(lean)))
      jet(x + lean * 5, y, -Math.PI / 2 + lean * 1.05, v, rand(1.5, 2.4), 4 + Math.floor(rand(0, 3)), rand(0, 0.035), land)
    }
    // The rebound column from the middle
    jet(x, y, -Math.PI / 2 + rand(-0.06, 0.06), Math.min(cap, 320), 1.9, 6, 0.15, land)
    for (let i = 0; i < Math.round(18 * k); i++) {
      const a = -Math.PI / 2 + rand(-1.35, 1.35)
      const v = Math.min(cap, rand(120, 420))
      blob(x, y, Math.cos(a) * v, Math.sin(a) * v, rand(0.45, 0.85), rand(0.8, 1.1), rand(0.3, 0.75), { age: -rand(0, 0.08), drag: 1.2 })
    }
    blob(x, y, 0, -30, 11, 0.75, 0.24, { gravity: 0 })
    haze(x, y - 6, Math.round(7 * k), 120)
    swells.push({ x, y, radius: 32 + 8 * k, flat: 0.34, width: 1.7, heat: 0.95, age: 0, life: 0.55, seed: rand(0, 6) })
  }

  /** Large, dim blobs that never reach the body threshold: a drifting glow */
  function haze(x: number, y: number, n: number, speed: number) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + rand(-1.5, 1.5)
      const v = rand(0.3, 1) * speed
      blob(x, y, Math.cos(a) * v, Math.sin(a) * v, rand(12, 20), rand(0.07, 0.13), rand(0.5, 0.95), { gravity: 0.03, drag: 3 })
    }
  }

  function spawnRipple(g: Geometry, x: number, y: number, k: number) {
    const room = Math.min(x, cw - x, y, ch - y) - 10
    const reach = Math.max(14, Math.min(Math.max(g.w, g.h) * 0.5 + 20, room))
    const n = k > 1.3 ? 4 : 3
    for (let i = 0; i < n; i++) swells.push({ x, y, radius: reach * (1 - i * 0.17), flat: 1, width: 2.5 - i * 0.35, heat: 1.15 - i * 0.1, age: -i * 0.17, life: 1.15 - i * 0.05, seed: rand(0, 6) })
    blob(x, y, 0, 0, 7, 0.9, 0.3, { gravity: 0 })
    haze(x, y, Math.round(5 * k), 90)
  }

  function spawnDrip(g: Geometry, side: number, k: number) {
    films.push({ g, age: 0, life: 0.6, seed: rand(0, 6) })
    const drops = Math.max(4, Math.round(7 * k))
    for (let i = 0; i < drops; i++) {
      const right = Math.random() < clamp(side, 0.3, 0.7)
      const out = rand(-12, Math.min(40, g.h * 0.5))
      const s = right ? nearestEdge(g, g.w - g.radius, 0) + out : nearestEdge(g, g.radius, 0) - out
      bead(g, s, rand(1, 1.6), 4, right ? 1 : -1, i * 0.06)
    }
  }

  function rainDrop(sh: Shower) {
    const { g } = sh
    const lx = rand(4, g.w - 4)
    const v = rand(420, 540)
    blob(g.ox + lx, 6, 0, v, rand(0.75, 1.25), 1.3, 1.2, { floor: g.oy + topAt(g, lx) - 0.5, host: g, burst: true, gravity: 0.6 })
  }

  function land(b: Blob) {
    const g = b.host!
    const s = nearestEdge(g, b.x - g.ox, b.floor - g.oy)
    // Flattens into the film on the edge
    bead(g, s, Math.min(1.5, b.r * 1.1), rand(0.2, 0.42))
    if (!b.burst) return
    for (let i = 0; i < 4; i++) {
      const a = -Math.PI / 2 + rand(-1.1, 1.1)
      const v = rand(90, 190)
      blob(b.x, b.floor - 1, Math.cos(a) * v, Math.sin(a) * v, rand(0.5, 0.85), 1.1, rand(0.2, 0.34))
    }
    blob(b.x, b.floor, 0, -8, 5, 0.5, 0.22, { gravity: 0 })
    // Only near the sides, where it soon runs down
    if (Math.min(b.x - g.ox, g.ox + g.w - b.x) < 44 && Math.random() < 0.4) bead(g, s, rand(1, 1.4), 4, b.x - g.ox > g.w / 2 ? 1 : -1)
  }

  function stepBead(b: Bead) {
    b.age += STEP
    if (!b.dir || b.age < 0.08) return
    const p = edgeAt(b.g, b.s)
    if (b.hang < 0) {
      b.v += (GRAVITY * 0.45 * Math.max(0.3, Math.abs(p.nx)) - b.v * 2.6) * STEP
      b.s += b.dir * b.v * STEP
      if (edgeAt(b.g, b.s).ny > 0.92) b.hang = 0
      return
    }
    b.hang += STEP
    b.v *= 1 - 6 * STEP
    b.s += b.dir * b.v * STEP
    if (b.hang < 0.34) return
    // Lets go as a short string, which draws out a thread behind the drop
    const x = b.g.ox + p.x
    const y = b.g.oy + p.y
    let tail: Blob | undefined
    for (let i = 0; i < 4; i++) tail = blob(x, y + 1 + i * 1.6, 0, 8 + i * 24, b.r * (i === 3 ? 1.15 : 0.5), 1.1 + i * 0.08, i === 3 ? 1 : 0.5, { gravity: 0.55 + i * 0.1, link: tail, snap: rand(12, 20) })
    b.age = Infinity
  }

  function step() {
    for (let i = 0, n = blobs.length; i < n; i++) {
      const b = blobs[i]!
      b.age += STEP
      if (b.age < 0) continue
      const drag = 1 - b.drag * STEP
      b.vx *= drag
      b.vy = b.vy * drag + GRAVITY * b.gravity * STEP
      const from = b.y
      b.x += b.vx * STEP
      b.y += b.vy * STEP
      const g = b.host
      if (g && b.vy > 0 && from <= b.floor && b.y >= b.floor && b.x > g.ox + 2 && b.x < g.ox + g.w - 2) {
        land(b)
        b.link = undefined
        b.age = Infinity
      }
      else if (b.y > ch + 10) b.age = Infinity
    }
    for (const b of beads) stepBead(b)
    for (const sh of showers) {
      sh.age += STEP
      if (sh.age > sh.life) continue
      sh.carry += STEP * sh.rate * (0.35 + 0.65 * Math.sin((Math.PI * sh.age) / sh.life))
      for (; sh.carry >= 1; sh.carry--) rainDrop(sh)
    }
  }

  const radiusOf = (b: Blob) => b.r * (1 - 0.3 * (b.age / b.life) ** 2)
  const heatOf = (b: Blob) => b.heat * (1 - (b.age / b.life) ** 2.4)
  const alive = (b: Blob) => b.age >= 0 && b.age < b.life

  function addBlobs() {
    for (const b of blobs) {
      const e = b.link
      if (!alive(b)) continue
      const r = radiusOf(b)
      const heat = heatOf(b)
      if (b.r > 4) {
        const t = b.age / b.life
        splat(b.x, b.y, r * (0.8 + 0.5 * t), heat * clamp(b.age / 0.05))
        continue
      }
      // A little motion smear, longer the faster it goes
      const smear = Math.min(0.022, 0.0001 * Math.hypot(b.vx, b.vy))
      stroke(b.x, b.y, r, heat, b.x - b.vx * smear, b.y - b.vy * smear, r * 0.4, heat * 0.6)
      if (!e) continue
      const gap = Math.hypot(e.x - b.x, e.y - b.y)
      if (gap > b.snap || b.age > THREAD || !alive(e)) {
        b.link = undefined
        continue
      }
      const thin = 1 - (gap / b.snap) ** 1.5
      const mx = (b.x + e.x) / 2
      const my = (b.y + e.y) / 2
      const mid = (r + radiusOf(e)) * 0.5 * (0.34 + 0.62 * thin)
      const warm = (heat + heatOf(e)) * 0.5 * (0.45 + 0.5 * thin)
      stroke(b.x, b.y, r * 0.8, heat * 0.9, mx, my, mid, warm)
      stroke(mx, my, mid, warm, e.x, e.y, radiusOf(e) * 0.8, heatOf(e) * 0.9)
    }
  }

  function addBeads() {
    for (const b of beads) {
      if (b.age < 0 || b.age > b.life) continue
      const { g } = b
      const grow = clamp(b.age / 0.1)
      if (!b.dir) {
        // Spreads thin along the edge as it dries
        const t = b.age / b.life
        const half = 1.5 + 7 * Math.sqrt(t)
        const heat = 0.85 * (1 - t) * grow
        const e = edgeAt(g, b.s - half)
        let ex = g.ox + e.x
        let ey = g.oy + e.y
        for (let i = -1; i <= 2; i++) {
          const q = edgeAt(g, b.s + (half * i) / 2)
          stroke(ex, ey, b.r * 0.5, heat, g.ox + q.x, g.oy + q.y, b.r * 0.5, heat, true)
          ex = g.ox + q.x
          ey = g.oy + q.y
        }
        continue
      }
      const n = Math.min(9, Math.ceil(b.v / 13))
      let p = edgeAt(g, b.s)
      let x = g.ox + p.x + p.nx * 0.7
      let y = g.oy + p.y + p.ny * 0.7
      const t = b.hang > 0 ? clamp(b.hang / 0.34) : 0
      const drop = 5 * t * t
      stroke(x, y, b.r * grow * (1 - 0.3 * t), 1.25 * grow, x, y + drop, b.r * grow * (1 + 0.15 * t), 1.3 * grow)
      for (let i = 1; i <= n; i++) {
        p = edgeAt(g, b.s - b.dir * i * 3)
        const nx = g.ox + p.x + p.nx * 0.4
        const ny = g.oy + p.y + p.ny * 0.4
        const k0 = 1 - (i - 1) / n
        const k1 = 1 - i / n
        stroke(x, y, b.r * 0.85 * (0.3 + 0.7 * k0), 1.1 * k0, nx, ny, b.r * 0.85 * (0.3 + 0.7 * k1), 1.1 * k1, true)
        x = nx
        y = ny
      }
    }
  }

  function addFilms() {
    for (const f of films) {
      const { g } = f
      const level = (1 - clamp(f.age / f.life)) ** 1.3 * clamp(f.age / 0.05)
      const n = Math.max(24, Math.round(g.perimeter / 3.2))
      let p = edgeAt(g, 0)
      let x = g.ox + p.x
      let y = g.oy + p.y
      let heat = 0
      for (let i = 1; i <= n; i++) {
        const u = (i / n) * Math.PI * 2
        p = edgeAt(g, (i / n) * g.perimeter)
        const nx = g.ox + p.x
        const ny = g.oy + p.y
        const h = level * (0.62 + 0.25 * Math.sin(u * 4 + f.seed + f.age * 9) + 0.2 * Math.sin(u * 9 - f.seed - f.age * 13))
        stroke(x, y, 0.85, i > 1 ? heat : h, nx, ny, 0.85, h, true)
        x = nx
        y = ny
        heat = h
      }
    }
  }

  function addSwells() {
    for (const o of swells) {
      if (o.age < 0 || o.age > o.life) continue
      const t = o.age / o.life
      const rx = o.radius * (1 - (1 - t) ** 2.4)
      const n = Math.max(16, Math.ceil(rx * 2.2))
      const heat = o.heat * (1 - t) ** 1.1 * clamp(o.age / 0.05)
      let x = 0
      let y = 0
      let level = 0
      let width = 0
      for (let i = 0; i <= n; i++) {
        const u = (i / n) * Math.PI * 2
        // Uneven like a real wavefront: it swells in places and wobbles a little
        const lump = clamp(0.58 + 0.28 * Math.sin(u * 3 + o.seed + o.age * 5) + 0.2 * Math.sin(u * 7 - o.seed - o.age * 8), 0.1)
        const k = rx * (1 + 0.026 * Math.sin(u * 4 - o.seed + o.age * 6))
        const nx = o.x + Math.cos(u) * k
        const ny = o.y + Math.sin(u) * k * o.flat
        const w = o.width * (0.5 + 0.5 * lump)
        if (i) stroke(x, y, width, level, nx, ny, w, heat * lump, true)
        x = nx
        y = ny
        level = heat * lump
        width = w
      }
    }
  }

  /** Fades and spreads the afterglow, and tops it up from the field */
  function stepWake(dt: number) {
    const decay = Math.exp(-dt * 6.5)
    const spread = Math.min(0.2, dt * 9)
    const stay = (1 - 4 * spread) * decay
    const side = spread * decay
    for (let y = 1; y < gh - 1; y++) {
      for (let i = y * gw + 1, end = i + gw - 2; i < end; i++) {
        const w = wake[i]! * stay + (wake[i - 1]! + wake[i + 1]! + wake[i - gw]! + wake[i + gw]!) * side
        const f = field[i]! * 0.4
        next[i] = w > f ? (w > 0.004 ? w : 0) : Math.min(0.4, f)
      }
    }
    const old = wake
    wake = next
    next = old
  }

  function drawField(ctx: CanvasRenderingContext2D, dt: number) {
    const lc = layer?.getContext('2d')
    if (!layer || !lc || !image || !pixels || !ramp) return
    field.fill(0)
    addBlobs()
    addBeads()
    addFilms()
    addSwells()
    // Squares add up in the field, so overlaps swell without blowing out
    for (let i = 0, n = field.length; i < n; i++) if (field[i]) field[i] = Math.sqrt(field[i]!)
    stepWake(dt)
    const scale = (LUT - 1) / LUT_MAX
    for (let i = 0, n = pixels.length; i < n; i++) {
      const v = field[i]! + wake[i]! * 0.85
      pixels[i] = v > 0.01 ? ramp[Math.min(LUT - 1, (v * scale) | 0)]! : 0
    }
    lc.putImageData(image, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    const bc = bloom?.getContext('2d')
    if (bloom && bc) {
      bc.clearRect(0, 0, bloom.width, bloom.height)
      bc.imageSmoothingQuality = 'high'
      bc.drawImage(layer, 0, 0, bloom.width, bloom.height)
      ctx.globalAlpha = dark ? 0.85 : 0.4
      ctx.drawImage(bloom, 0, 0, cw, ch)
      ctx.globalAlpha = 1
    }
    ctx.drawImage(layer, 0, 0, cw, ch)
  }

  function drawSheen(ctx: CanvasRenderingContext2D, o: Sheen) {
    const k = clamp(1 - o.age / o.life) ** 2 * clamp(o.age / 0.06)
    const at = (v: number) => {
      const c = o.paint[Math.floor((v / LUT_MAX) * (LUT - 1))]!
      return `rgb(${c & 255},${(c >> 8) & 255},${(c >> 16) & 255})`
    }
    ctx.beginPath()
    ctx.roundRect(o.g.ox, o.g.oy, o.g.w, o.g.h, o.g.radius)
    ctx.strokeStyle = at(0.4)
    for (const w of [12, 8, 5, 3]) {
      ctx.globalAlpha = k * 0.12
      ctx.lineWidth = w
      ctx.stroke()
    }
    ctx.strokeStyle = at(0.8)
    ctx.globalAlpha = k * 0.85
    ctx.lineWidth = 1.2
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  function draw(ctx: CanvasRenderingContext2D, dt: number) {
    for (clock += dt; clock >= STEP; clock -= STEP) step()

    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    for (const o of sheens) {
      o.age += dt
      drawSheen(ctx, o)
    }
    for (const o of swells) o.age += dt
    for (const f of films) f.age += dt
    drawField(ctx, dt)

    const wet = blobs.length + beads.length + films.length + swells.length + showers.length > 0
    keep(blobs, b => b.age < b.life)
    keep(beads, b => b.age < b.life)
    keep(films, f => f.age < f.life)
    keep(swells, o => o.age < o.life)
    keep(showers, o => o.age < o.life)
    keep(sheens, o => o.age < o.life)
    if (wet) afterglow = 0.5
    else afterglow -= dt
    return wet || sheens.length > 0 || (afterglow > 0 && !!layer)
  }

  function sizeCanvas(cv: HTMLCanvasElement) {
    const host = cv.getBoundingClientRect()
    dpr = Math.min(window.devicePixelRatio || 1, 3)
    cw = host.width
    ch = host.height
    const pw = Math.round(cw * dpr)
    const ph = Math.round(ch * dpr)
    if (cv.width !== pw || cv.height !== ph) {
      cv.width = pw
      cv.height = ph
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

  function tick(now: number) {
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
    last = now
    if (draw(ctx, dt)) raf = requestAnimationFrame(tick)
    else stop()
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    clear()
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  /**
   * Fires an effect. `origin` is in client coordinates; without one the effect starts at the
   * element's centre, and a drip all round.
   */
  function trigger(origin?: WaterSplashOrigin, burst: WaterSplashBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    const opts = toValue(options)
    const preset = burst.preset ?? 'splash'
    const intensity = clamp(burst.intensity ?? opts.intensity ?? 1, 0, 2)
    const host = cv.parentElement ?? el
    dark = isDark(host)
    const paint = paintOf(resolveColor(host, burst.color ?? opts.color ?? 'var(--ui-info)') ?? { r: 56, g: 152, b: 236 })
    const hostRect = sizeCanvas(cv)
    const g = measure(el, hostRect)
    if (!g.w || !g.h) return
    const x = origin ? origin.x - hostRect.left : g.ox + g.w / 2
    const y = origin ? origin.y - hostRect.top : g.oy + g.h / 2

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) sheens.push({ g, age: 0, life: 0.5, paint })
    else spawn(preset, g, x, y, !!origin, paint, intensity)

    active.value = true
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  onBeforeUnmount(stop)

  return { trigger, stop, active }
}
