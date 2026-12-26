import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

export interface FireworksOptions {
  /** Any CSS colour, `var(--ui-primary)` included */
  color?: string
  /** Colours for the shells of `celebrate`; the first one defaults to `color` */
  palette?: string[]
  /** Scales the number of stars and the size of the shells, 0–2 */
  intensity?: number
}

export interface FireworksOrigin {
  x: number
  y: number
}

/**
 * - `rocket`: a comet climbs from the origin and throws out a ring of comets that split into crosses
 *   one after another, each split setting off the next with a snap of lightning; the tips crackle
 * - `pop`: a tiny chain right at the origin, e.g. a checkbox or a tick
 * - `celebrate`: a fan of comets sweeps along the top edge and splits in turn, then a large ring closes it
 */
export type FireworksPreset = 'rocket' | 'pop' | 'celebrate'

export interface FireworksBurst {
  preset?: FireworksPreset
  /** Colour for this burst only; defaults to the options' colour */
  color?: string
  /** Another element under the same canvas to launch from; defaults to the composable's target */
  target?: HTMLElement
  /** Intensity for this burst only, 0–2 */
  intensity?: number
}

interface Rgb { r: number, g: number, b: number }

interface Paint {
  /** Colours of a cooling light, from white-hot to its deep end */
  ramp: string[]
  /** Soft round light in the colour with a hot centre */
  glow: HTMLCanvasElement
}

/** A streak on a closed-form path; `arms` makes it split at the end of its life */
interface Comet {
  x: number
  y: number
  /** Reach in px, before drag stops it */
  rx: number
  ry: number
  drag: number
  fall: number
  age: number
  life: number
  trail: number
  width: number
  arms: number
  /** Reach of the arms it splits into */
  span: number
  /** The comet its split sets off */
  next?: Comet
  /** Snaps where it dies */
  crackle: number
  paint: Paint
}

interface Rocket {
  x: number
  y: number
  tx: number
  ty: number
  age: number
  life: number
  carry: number
  paint: Paint
  radius: number
  count: number
}

/** Lightning from a fixed point to a comet in flight */
interface Bolt {
  x: number
  y: number
  to?: Comet
  tx: number
  ty: number
  age: number
  life: number
  /** Seconds until the shape is rolled again */
  hold: number
  points: Float32Array
  paint: Paint
}

/** A crackle: a tiny star of needles that lasts a few frames */
interface Snap {
  x: number
  y: number
  size: number
  turn: number
  age: number
  life: number
  paint: Paint
}

interface Flash {
  x: number
  y: number
  radius: number
  age: number
  life: number
  /** Swells and fades instead of flashing */
  soft: boolean
  paint: Paint
}

const SEGMENTS = 9
const KNOTS = 9
const MAX_COMETS = 320
const MAX_SNAPS = 400
const RAMP = 16
const WHITE: Rgb = { r: 255, g: 255, b: 255 }
const BLACK: Rgb = { r: 0, g: 0, b: 0 }

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
const rgba = (c: Rgb, a: number) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${clamp(a, 0, 1).toFixed(3)})`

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

/** Turns the hue towards its richer neighbour (blue to violet, green to gold, red to amber), as cooling light does */
function drift(c: Rgb, amount: number): Rgb {
  const max = Math.max(c.r, c.g, c.b)
  const min = Math.min(c.r, c.g, c.b)
  const d = max - min
  if (d < 12) return c
  let h = max === c.r ? ((c.g - c.b) / d) % 6 : max === c.g ? (c.b - c.r) / d + 2 : (c.r - c.g) / d + 4
  h = (h * 60 + 360) % 360
  h += amount * (h >= 60 && h < 180 ? -36 : h >= 180 && h < 300 ? 38 : h >= 20 && h < 60 ? -20 : 26)
  const channel = (n: number) => {
    const k = (n + h / 60 + 6) % 6
    return max - d * Math.max(0, Math.min(k, 4 - k, 1))
  }
  return { r: channel(5), g: channel(3), b: channel(1) }
}

function sprite(size: number, paint: (ctx: CanvasRenderingContext2D, r: number) => void) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = size
  const ctx = cv.getContext('2d')
  if (ctx) paint(ctx, size / 2)
  return cv
}

function makePaint(color: Rgb, dark: boolean): Paint {
  const hot = dark ? mix(color, WHITE, 0.86) : mix(color, BLACK, 0.12)
  const deep = dark ? drift(color, 1) : drift(color, 1)
  const ramp = Array.from({ length: RAMP }, (_, i) => {
    const t = i / (RAMP - 1)
    return rgba(t < 0.3 ? mix(hot, color, t / 0.3) : mix(color, deep, (t - 0.3) / 0.7), 1)
  })
  const glow = sprite(128, (ctx, r) => {
    const g = ctx.createRadialGradient(r, r, 0, r, r, r)
    // Falls off like light in haze: a small hot centre and a long faint skirt
    g.addColorStop(0, rgba(hot, 1))
    g.addColorStop(0.07, rgba(mix(hot, color, 0.35), 0.75))
    g.addColorStop(0.18, rgba(color, 0.36))
    g.addColorStop(0.4, rgba(color, 0.12))
    g.addColorStop(0.7, rgba(deep, 0.03))
    g.addColorStop(1, rgba(deep, 0))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, r * 2, r * 2)
  })
  return { ramp, glow }
}

/** Spreads the drawn light softly over its surroundings, through copies at a quarter and an eighth of the size */
function createBloom() {
  const levels = [2, 4, 8].map(scale => ({ scale, cv: document.createElement('canvas') }))
  return {
    apply(ctx: CanvasRenderingContext2D, w: number, h: number, dark: boolean, strength: number) {
      let src = ctx.canvas
      for (const { cv, scale } of levels) {
        const cw = Math.ceil(w / scale)
        const ch = Math.ceil(h / scale)
        if (cv.width !== cw || cv.height !== ch) {
          cv.width = cw
          cv.height = ch
        }
        const c = cv.getContext('2d')
        if (!c) return
        c.imageSmoothingQuality = 'medium'
        c.globalCompositeOperation = 'copy'
        c.drawImage(src, 0, 0, cw, ch)
        src = cv
      }
      // On light the spread goes under the drawing, as a tint around it
      ctx.globalCompositeOperation = dark ? 'lighter' : 'destination-over'
      ctx.imageSmoothingQuality = 'high'
      ctx.globalAlpha = strength * (dark ? 0.55 : 0.35)
      ctx.drawImage(levels[1]!.cv, 0, 0, w, h)
      ctx.globalAlpha = strength * (dark ? 0.6 : 0.3)
      ctx.drawImage(levels[2]!.cv, 0, 0, w, h)
      ctx.globalAlpha = 1
    },
    release() {
      for (const { cv } of levels) cv.width = cv.height = 0
    },
  }
}

/** Drops the finished items in place */
function sweep<T>(list: T[], alive: (item: T) => boolean) {
  let w = 0
  for (const item of list) if (alive(item)) list[w++] = item
  list.length = w
}

/**
 * Draws chain-reaction fireworks on `canvas` around `target` (or another element under it).
 * The canvas overlays the target and should leave room around it, above all, for the bursts.
 */
export function useFireworksOpus3(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FireworksOptions> = {},
) {
  const active = ref(false)
  let bloom: ReturnType<typeof createBloom> | undefined
  let paints = new Map<string, Paint>()
  let dark = true
  let width = 0
  let height = 0
  let laidOut = 0
  let raf = 0
  let last = 0

  function sizeCanvas(cv: HTMLCanvasElement) {
    const host = cv.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    width = host.width
    height = host.height
    laidOut = cv.clientWidth
    const cw = Math.round(width * dpr)
    const ch = Math.round(height * dpr)
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw
      cv.height = ch
    }
    cv.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0)
    return host
  }

  function paintOf(color: Rgb) {
    const key = `${dark}${rgba(color, 1)}`
    let paint = paints.get(key)
    if (!paint) {
      paint = makePaint(color, dark)
      paints.set(key, paint)
    }
    return paint
  }

  function light(ctx: CanvasRenderingContext2D, paint: Paint, x: number, y: number, radius: number, alpha: number) {
    if (alpha <= 0.004) return
    ctx.globalAlpha = Math.min(1, alpha)
    ctx.drawImage(paint.glow, x - radius, y - radius, radius * 2, radius * 2)
  }
  let comets: Comet[] = []
  let rockets: Rocket[] = []
  let bolts: Bolt[] = []
  let snaps: Snap[] = []
  let flashes: Flash[] = []
  // Result of `place`, so the hot loop allocates nothing
  let px = 0
  let py = 0

  function place(c: Comet, t: number) {
    const e = 1 - Math.exp(-c.drag * t)
    px = c.x + c.rx * e
    py = c.y + c.ry * e + c.fall * (t - e / c.drag)
  }

  function flash(x: number, y: number, radius: number, life: number, paint: Paint) {
    flashes.push({ x, y, radius, age: 0, life, soft: false, paint })
  }

  function bolt(x: number, y: number, tx: number, ty: number, life: number, paint: Paint, to?: Comet) {
    bolts.push({ x, y, tx, ty, to, age: 0, life, hold: 0, points: new Float32Array(KNOTS * 2), paint })
  }

  /** Comets in a ring, lit one after another: each one's split sets off its neighbour */
  function ring(x: number, y: number, radius: number, count: number, paint: Paint, o: { first: number, step: number, gap: number, arms: number, span: number, drag: number }) {
    const turn = rand(0, Math.PI * 2)
    const dir = Math.random() < 0.5 ? 1 : -1
    let before: Comet | undefined
    for (let i = 0; i < count && comets.length < MAX_COMETS; i++) {
      const a = turn + dir * (i / count) * Math.PI * 2 + rand(-0.12, 0.12)
      const life = o.first + i * o.step
      // Reach chosen so every comet splits at about the same distance, however late its turn comes
      const reach = (radius * rand(0.88, 1.1)) / (1 - Math.exp(-o.drag * life))
      const c: Comet = {
        x: x + Math.cos(a) * radius * o.gap,
        y: y + Math.sin(a) * radius * o.gap,
        rx: Math.cos(a) * reach * (1 - o.gap),
        ry: Math.sin(a) * reach * (1 - o.gap),
        drag: o.drag,
        fall: radius * 0.18,
        age: 0,
        life,
        trail: Math.min(0.42, life),
        width: clamp(radius / 26, 1.1, 1.9),
        arms: o.arms,
        span: o.span,
        crackle: 0,
        paint,
      }
      if (before) before.next = c
      before = c
      comets.push(c)
    }
  }

  function split(c: Comet) {
    place(c, c.life)
    const x = px
    const y = py
    const k = Math.exp(-c.drag * c.life)
    const vx = c.rx * c.drag * k
    const vy = c.ry * c.drag * k
    const way = Math.atan2(c.ry, c.rx) + Math.PI / 4 + rand(-0.12, 0.12)
    const drag = 5.2
    for (let i = 0; i < c.arms && comets.length < MAX_COMETS; i++) {
      const a = way + (i / c.arms) * Math.PI * 2
      const reach = c.span * rand(0.88, 1.08)
      comets.push({
        x, y,
        // The arms keep some of the comet's own speed
        rx: Math.cos(a) * reach + (vx * 0.45) / drag,
        ry: Math.sin(a) * reach + (vy * 0.45) / drag,
        drag,
        fall: c.span * 0.9,
        age: 0,
        life: rand(0.5, 0.68) * clamp(c.span / 24, 0.45, 1.1),
        trail: 0.4 * clamp(c.span / 24, 0.5, 1),
        width: c.width * 0.72,
        arms: 0,
        span: 0,
        crackle: Math.random() < 0.8 ? 1 + ((Math.random() * 2.4) | 0) : 0,
        paint: c.paint,
      })
    }
    flash(x, y, c.span * 0.95, 0.2, c.paint)
    snaps.push({ x, y, size: c.span * 0.34, turn: way, age: 0, life: 0.09, paint: c.paint })
    if (c.next) bolt(x, y, 0, 0, 0.12, c.paint, c.next)
  }

  function crackle(c: Comet) {
    place(c, c.life)
    for (let i = 0; i < c.crackle && snaps.length < MAX_SNAPS; i++) {
      snaps.push({
        x: px + rand(-5, 5), y: py + rand(-4, 6),
        size: c.width * rand(1.1, 2.9), turn: rand(0, Math.PI),
        age: -rand(0, c.life * 0.5), life: rand(0.05, 0.1), paint: c.paint,
      })
    }
  }

  function drawComet(ctx: CanvasRenderingContext2D, c: Comet) {
    const { ramp } = c.paint
    const head = c.age
    const tail = Math.max(0, c.age - c.trail)
    const burn = c.age / c.life
    // A comet about to split swells; an arm burns down
    const level = c.arms ? 0.8 + 0.2 * burn : 1 - burn ** 3
    // A wide faint body under a bright needle, both tapering to the tail
    for (let pass = 0; pass < 2; pass++) {
      place(c, tail)
      let x = px
      let y = py
      for (let i = 1; i <= SEGMENTS; i++) {
        const f = i / SEGMENTS
        place(c, tail + (head - tail) * f)
        ctx.globalAlpha = level * (pass ? (dark ? f : f ** 0.6) : f * f * (dark ? 0.45 : 0.24))
        ctx.strokeStyle = ramp[pass ? ((1 - f) * 0.75 * RAMP) | 0 : (0.4 * RAMP) | 0]!
        ctx.lineWidth = pass ? c.width * (0.25 + 0.75 * f) : c.width * (1 + 2.4 * f)
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(px, py)
        ctx.stroke()
        x = px
        y = py
      }
    }
    light(ctx, c.paint, px, py, c.width * (c.arms ? 5.2 + 2.6 * burn : 4.6), level * (dark ? 1 : 0.45))
    if (!dark) {
      ctx.globalAlpha = level
      ctx.fillStyle = ramp[0]!
      ctx.beginPath()
      ctx.arc(px, py, c.width * 0.85, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  /** New jagged line between the ends, wildest in the middle */
  function roll(b: Bolt) {
    const nx = b.ty - b.y
    const ny = b.x - b.tx
    for (let i = 0; i < KNOTS; i++) {
      const f = i / (KNOTS - 1)
      const j = i && i < KNOTS - 1 ? rand(-0.13, 0.13) * (0.5 + Math.sin(Math.PI * f)) : 0
      b.points[i * 2] = b.x + (b.tx - b.x) * f + nx * j
      b.points[i * 2 + 1] = b.y + (b.ty - b.y) * f + ny * j
    }
  }

  function drawBolt(ctx: CanvasRenderingContext2D, b: Bolt, dt: number) {
    if (b.to) {
      place(b.to, Math.min(b.to.age, b.to.life))
      b.tx = px
      b.ty = py
    }
    b.hold -= dt
    if (b.hold <= 0) {
      roll(b)
      b.hold = 0.03
    }
    const fade = 1 - (b.age / b.life) ** 2
    ctx.beginPath()
    ctx.moveTo(b.points[0]!, b.points[1]!)
    for (let i = 1; i < KNOTS; i++) ctx.lineTo(b.points[i * 2]!, b.points[i * 2 + 1]!)
    ctx.strokeStyle = b.paint.ramp[(0.4 * RAMP) | 0]!
    ctx.globalAlpha = fade * (dark ? 0.12 : 0.1)
    ctx.lineWidth = 6
    ctx.stroke()
    ctx.globalAlpha = fade * (dark ? 0.4 : 0.3)
    ctx.lineWidth = 2.2
    ctx.stroke()
    ctx.strokeStyle = b.paint.ramp[0]!
    ctx.globalAlpha = fade
    ctx.lineWidth = 1.1
    ctx.stroke()
  }

  function drawSnap(ctx: CanvasRenderingContext2D, s: Snap) {
    const t = s.age / s.life
    const fade = 1 - t * t
    const r = s.size * (0.6 + 0.4 * Math.sqrt(t))
    ctx.globalAlpha = fade
    ctx.strokeStyle = s.paint.ramp[dark ? 0 : 3]!
    ctx.lineWidth = 0.8
    ctx.beginPath()
    // Needles of uneven length, so it reads as a spark and not as an asterisk
    for (let i = 0; i < 7; i++) {
      const a = s.turn + i * 0.9 + Math.sin(s.turn * 7 + i * 2.3) * 0.35
      const l = r * (0.35 + 0.95 * Math.abs(Math.sin(s.turn * 5 + i * 1.9)))
      ctx.moveTo(s.x + Math.cos(a) * l * 0.2, s.y + Math.sin(a) * l * 0.2)
      ctx.lineTo(s.x + Math.cos(a) * l, s.y + Math.sin(a) * l)
    }
    ctx.stroke()
    light(ctx, s.paint, s.x, s.y, s.size * 3.2, fade * (dark ? 1 : 0.4))
  }

  function drawRocket(ctx: CanvasRenderingContext2D, r: Rocket, dt: number) {
    const t = clamp(r.age / r.life, 0, 1)
    const from = Math.max(0, t - 0.3)
    let x = 0
    let y = 0
    for (let i = 0; i <= SEGMENTS; i++) {
      const f = i / SEGMENTS
      const u = from + (t - from) * f
      const nx = r.x + (r.tx - r.x) * u
      const ny = r.y + (r.ty - r.y) * (1 - (1 - u) ** 1.7)
      if (i) {
        ctx.globalAlpha = f * f
        ctx.strokeStyle = r.paint.ramp[((1 - f) * 0.75 * RAMP) | 0]!
        ctx.lineWidth = 0.4 + 1.8 * f
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(nx, ny)
        ctx.stroke()
      }
      x = nx
      y = ny
    }
    light(ctx, r.paint, x, y, 11, 1)
    // Small discharges jump off its tail
    r.carry += dt * 26
    if (r.carry >= 1) {
      r.carry = 0
      bolt(x, y + rand(4, 12), x + rand(-9, 9), y + rand(12, 26), 0.05, r.paint)
    }
  }

  function draw(ctx: CanvasRenderingContext2D, dt: number) {
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, width, height)
    if (dark) ctx.globalCompositeOperation = 'lighter'
    // Butt caps: round ones would overlap and bead the streaks
    ctx.lineCap = 'butt'
    ctx.lineJoin = 'round'

    for (const f of flashes) {
      f.age += dt
      const t = f.age / f.life
      if (t < 0 || t > 1) continue
      const a = f.soft ? Math.sin(Math.PI * t) * 0.8 : (1 - t) ** 2
      light(ctx, f.paint, f.x, f.y, f.radius * (0.75 + 0.25 * t), a * (dark ? 1 : 0.5))
    }
    for (const r of rockets) {
      r.age += dt
      if (r.age < 0) continue
      if (r.age < r.life) {
        drawRocket(ctx, r, dt)
        continue
      }
      ring(r.tx, r.ty, r.radius, r.count, r.paint, { first: 0.3, step: 0.055, gap: 0, arms: 4, span: r.radius * 0.78, drag: 3 })
      flash(r.tx, r.ty, Math.min(r.radius * 2.1, r.ty), 0.28, r.paint)
    }
    // Comets that split add their arms to the end of the list and get their first frame right away
    for (let i = 0; i < comets.length; i++) {
      const c = comets[i]!
      c.age += dt
      if (c.age < 0) continue
      if (c.age < c.life) drawComet(ctx, c)
      else if (c.arms) split(c)
      else crackle(c)
    }
    for (const b of bolts) {
      b.age += dt
      if (b.age < b.life) drawBolt(ctx, b, dt)
    }
    for (const s of snaps) {
      s.age += dt
      if (s.age > 0 && s.age < s.life) drawSnap(ctx, s)
    }
    bloom?.apply(ctx, width, height, dark, 1.15)

    sweep(flashes, f => f.age < f.life)
    sweep(rockets, r => r.age < r.life)
    sweep(comets, c => c.age < c.life)
    sweep(bolts, b => b.age < b.life)
    sweep(snaps, s => s.age < s.life)
    return flashes.length + rockets.length + comets.length + bolts.length + snaps.length > 0
  }

  function tick(now: number) {
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
    last = now
    // The wrapper can grow or shrink on the same press, e.g. with a new label
    if (cv.clientWidth !== laidOut) sizeCanvas(cv)
    if (draw(ctx, dt)) raf = requestAnimationFrame(tick)
    else stop()
  }

  function start() {
    active.value = true
    if (raf) return
    last = performance.now()
    raf = requestAnimationFrame(tick)
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    comets = []
    rockets = []
    bolts = []
    snaps = []
    flashes = []
    paints = new Map()
    bloom?.release()
    bloom = undefined
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  /**
   * Fires fireworks. `origin` is in client coordinates: a rocket launches from the element's top edge above it
   * (from the top centre without one), a pop bursts right there (at the element's centre without one).
   */
  function trigger(origin?: FireworksOrigin, burst: FireworksBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    const opts = toValue(options)
    const preset = burst.preset ?? 'rocket'
    const intensity = clamp(burst.intensity ?? opts.intensity ?? 1, 0, 2)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const host = cv.parentElement ?? el
    dark = isDark(host)
    const css = burst.color ?? opts.color ?? 'var(--ui-primary)'
    const fallback = { r: 96, g: 165, b: 250 }
    const paint = paintOf(resolveColor(host, css) ?? fallback)
    bloom ??= createBloom()

    const hostRect = sizeCanvas(cv)
    const rect = el.getBoundingClientRect()
    const ox = rect.left - hostRect.left
    const oy = rect.top - hostRect.top
    const at = origin ? { x: origin.x - hostRect.left, y: origin.y - hostRect.top } : undefined
    // The part of the canvas that is on screen, so no shell opens out of sight
    const left = Math.max(0, -hostRect.left)
    const right = Math.min(width, window.innerWidth - hostRect.left)
    const top = Math.min(Math.max(0, -hostRect.top), Math.max(0, oy - 60))
    const room = Math.max(24, oy - top)
    const size = 0.75 + 0.25 * intensity
    const glow = (x: number, y: number, radius: number, delay: number, life: number, p: Paint) => {
      flashes.push({ x, y, radius, age: -delay, life, soft: true, paint: p })
    }
    const launch = (x: number, tx: number, ty: number, radius: number, count: number, p: Paint, delay: number) => {
      if (reduced) glow(tx, ty, Math.min(radius * 1.9, ty), delay, 0.8, p)
      else rockets.push({ x, y: oy, tx, ty, age: -delay, life: clamp(0.26 + (oy - ty) / 620, 0.3, 0.62), carry: 0, paint: p, radius, count })
    }

    if (preset === 'pop') {
      const x = at?.x ?? ox + rect.width / 2
      const y = at?.y ?? oy + rect.height / 2
      const radius = 27 * size
      if (reduced) glow(x, y, radius * 2, 0, 0.5, paint)
      else {
        ring(x, y, radius, clamp(Math.round(7 * intensity), 4, 10), paint, { first: 0.13, step: 0.028, gap: 0.45, arms: 4, span: radius * 0.42, drag: 7 })
        flash(x, y, radius * 1.6, 0.18, paint)
      }
    }
    else if (preset === 'celebrate') {
      const list = opts.palette?.length ? opts.palette : [css, 'var(--ui-warning)', 'var(--ui-success)', 'var(--ui-error)']
      const colors = list.map(c => paintOf(resolveColor(host, c) ?? fallback))
      const count = clamp(Math.round(7 * intensity), 4, 10)
      const dir = Math.random() < 0.5 ? 1 : -1
      const mid = ox + rect.width / 2
      let before: Comet | undefined
      for (let i = 0; i < count; i++) {
        // From side to side along the edge, leaning out more towards the ends
        const f = dir * ((i / (count - 1)) * 2 - 1)
        const p = colors[(i + 1) % colors.length]!
        const x = mid + f * rect.width * 0.4
        const span = Math.min(26 * size, room * 0.16)
        const tx = clamp(mid + f * rect.width * 0.72, left + span * 1.8, right - span * 1.8)
        const ty = oy - room * (0.52 - 0.2 * f * f) + rand(-4, 4)
        if (reduced) {
          if (i % 2 === 0) glow(tx, ty, span * 2, i * 0.08, 0.7, p)
          continue
        }
        const drag = 3.4
        const life = 0.42
        const e = 1 - Math.exp(-drag * life)
        const c: Comet = {
          x, y: oy, rx: (tx - x) / e, ry: (ty - oy) / e, drag, fall: 0,
          age: -i * 0.085, life, trail: 0.34, width: 1.6, arms: i % 2 ? 4 : 6, span, crackle: 0, paint: p,
        }
        if (before) before.next = c
        before = c
        comets.push(c)
      }
      const radius = Math.min(54 * size, room * 0.265)
      launch(mid, clamp(mid + rand(-8, 8), left + radius * 1.5, right - radius * 1.5), Math.max(top + radius * 1.95, oy - room * 0.6), radius, clamp(Math.round(10 * intensity), 6, 14), colors[0]!, 0.75)
    }
    else {
      const x = at ? clamp(at.x, ox + 6, ox + rect.width - 6) : ox + rect.width / 2
      const radius = Math.min(52 * size, room * 0.27)
      const tx = clamp(x + rand(-10, 10), left + radius * 1.5, right - radius * 1.5)
      launch(x, tx, Math.max(top + radius * 1.95, oy - room * 0.52), radius, clamp(Math.round(10 * intensity), 5, 14), paint, 0)
      if (!reduced) {
        flash(x, oy, 16, 0.16, paint)
        for (const side of [-1, 1]) bolt(x, oy, x + side * rand(14, 26), oy + rand(-3, 1), 0.09, paint)
      }
    }
    start()
  }

  onBeforeUnmount(stop)

  return { trigger, stop, active }
}
