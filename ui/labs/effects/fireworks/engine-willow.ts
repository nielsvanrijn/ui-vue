import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { watchOnScreen } from '../../../motion'
import { createClipFade } from '../clip'
import { densityOf, pointOf, rectOf, scaleOf } from '../space'
import { FIREWORKS_SUPPORT } from './support'
import type { FireworksBurst, FireworksOptions, FireworksOrigin, FireworksPreset } from './useFireworks'

interface Rgb { r: number, g: number, b: number }

interface Paint {
  /** Colours of a cooling light, from white-hot to its deep end */
  ramp: string[]
  /** Soft round light in the colour with a hot centre */
  glow: HTMLCanvasElement
  /** Pieces of thread (x, y, x, y) and glints (x, y, radius) that look the same, each group drawn in one go */
  lines: Map<number, number[]>
  dots: Map<number, number[]>
}

/** A star of a willow: a point on a closed-form path that leaves a thread of light behind it */
interface Thread {
  x: number
  y: number
  /** Reach of the throw in px, before drag stops it */
  rx: number
  ry: number
  drag: number
  /** Speed it settles to while falling, px/s */
  fall: number
  /** Sideways bend, px/s² */
  sway: number
  age: number
  /** Seconds the star burns; its thread lingers `trail` seconds longer */
  life: number
  trail: number
  width: number
  level: number
  /** Glints shed per second */
  shed: number
  carry: number
  paint: Paint
}

interface Rocket {
  x: number
  y: number
  tx: number
  ty: number
  age: number
  life: number
  phase: number
  carry: number
  paint: Paint
  shell: Shell
}

interface Shell { radius: number, count: number }

interface Glint {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
  hue: number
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

const SEGMENTS = 18
const MAX_THREADS = 420
const MAX_GLINTS = 500
/** Speed at which light left behind sinks, px/s */
const SINK = 9
const RAMP = 16
/** Steps of opacity, and of width per px, that pieces of thread are grouped by */
const SHADES = 20
const WIDTHS = 10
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
  return { ramp, glow, lines: new Map(), dots: new Map() }
}

/** Spreads the drawn light softly over its surroundings, through copies at a quarter and an eighth of the size; `sparse` draws only the last */
function createBloom(sparse: boolean) {
  const levels = (sparse ? [4 / 3, 8 / 3, 16 / 3] : [2, 4, 8]).map(scale => ({ scale, cv: document.createElement('canvas') }))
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
      if (!sparse) {
        ctx.globalAlpha = strength * (dark ? 0.55 : 0.35)
        ctx.drawImage(levels[1]!.cv, 0, 0, w, h)
      }
      ctx.globalAlpha = Math.min(1, strength * (sparse ? dark ? 1 : 0.6 : dark ? 0.6 : 0.3))
      ctx.drawImage(levels[2]!.cv, 0, 0, w, h)
      ctx.globalAlpha = 1
    },
    release() {
      for (const { cv } of levels) cv.width = cv.height = 0
    },
  }
}

function gather(groups: Map<number, number[]>, key: number) {
  let group = groups.get(key)
  if (!group) groups.set(key, group = [])
  return group
}

/** Draws the gathered pieces of thread */
function strokeLines(ctx: CanvasRenderingContext2D, { ramp, lines }: Paint) {
  for (const [key, group] of lines) {
    if (!group.length) continue
    ctx.strokeStyle = ramp[key % RAMP]!
    ctx.globalAlpha = (Math.floor(key / RAMP) % 64) / SHADES
    ctx.lineWidth = Math.floor(key / RAMP / 64) / WIDTHS
    ctx.beginPath()
    for (let i = 0; i < group.length; i += 4) {
      ctx.moveTo(group[i]!, group[i + 1]!)
      ctx.lineTo(group[i + 2]!, group[i + 3]!)
    }
    ctx.stroke()
    group.length = 0
  }
}

/** Draws the gathered glints */
function fillDots(ctx: CanvasRenderingContext2D, { ramp, dots }: Paint) {
  for (const [key, group] of dots) {
    if (!group.length) continue
    ctx.fillStyle = ramp[key % RAMP]!
    ctx.globalAlpha = Math.floor(key / RAMP) / SHADES
    ctx.beginPath()
    for (let i = 0; i < group.length; i += 3) {
      const x = group[i]!
      const r = group[i + 2]!
      ctx.moveTo(x + r, group[i + 1]!)
      ctx.arc(x, group[i + 1]!, r, 0, Math.PI * 2)
    }
    ctx.fill()
    group.length = 0
  }
}

/** Drops the finished items in place */
function sweep<T>(list: T[], alive: (item: T) => boolean) {
  let w = 0
  for (const item of list) if (alive(item)) list[w++] = item
  list.length = w
}

/**
 * Draws willow fireworks on `canvas` around `target` (or another element under it).
 * The canvas overlays the target and should leave room around it, above all, for the shells.
 */
export function useWillowFireworks(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FireworksOptions> = {},
) {
  const active = ref(false)
  const fade = createClipFade()
  let bloom: ReturnType<typeof createBloom> | undefined
  let paints = new Map<string, Paint>()
  let dark = true
  let width = 0
  let height = 0
  let laidOut = 0
  let zoom = 1
  let raf = 0
  let sight: (() => void) | undefined
  let last = 0
  /** A slow device gets fewer and larger stars on a coarser canvas; decided per show */
  let sparse = false
  let unwatch: (() => void) | undefined

  function sizeCanvas(cv: HTMLCanvasElement) {
    zoom = scaleOf(cv)
    const host = rectOf(cv, zoom)
    const dpr = densityOf(zoom, sparse ? 1.5 : 3)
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
  let threads: Thread[] = []
  let rockets: Rocket[] = []
  let flashes: Flash[] = []
  // Glints are reused: the first `glintCount` are alive
  let glints: Glint[] = []
  let glintCount = 0
  // Result of `place`, so the hot loop allocates nothing
  let px = 0
  let py = 0

  function glint(x: number, y: number, vx: number, vy: number, life: number, size: number, hue: number, paint: Paint) {
    if (glintCount >= MAX_GLINTS) return
    const g = glints[glintCount] ??= { x, y, vx, vy, age: 0, life, size, hue, paint }
    glintCount++
    g.x = x
    g.y = y
    g.vx = vx
    g.vy = vy
    g.age = 0
    g.life = life
    g.size = size
    g.hue = hue
    g.paint = paint
  }

  /** Where the light the star left at `s` seconds is now, `since` seconds later */
  function place(t: Thread, s: number, since: number) {
    const e = 1 - Math.exp(-t.drag * s)
    px = t.x + t.rx * e + t.sway * s * s
    py = t.y + t.ry * e + t.fall * (s - e / t.drag) + SINK * since
  }

  function open(x: number, y: number, shell: Shell, paint: Paint) {
    const { radius } = shell
    const count = sparse ? Math.ceil(shell.count * 0.75) : shell.count
    // Evenly spread directions on a sphere, so the umbrella has no holes or clumps
    const golden = Math.PI * (3 - Math.sqrt(5))
    const turn = rand(0, Math.PI * 2)
    for (let i = 0; i < count && threads.length < MAX_THREADS; i++) {
      const v = 1 - (2 * (i + 0.5)) / count
      const ring = Math.sqrt(1 - v * v)
      const a = i * golden + turn + rand(-0.12, 0.12)
      const dx = ring * Math.cos(a)
      const near = ring * Math.sin(a)
      const reach = radius * rand(0.86, 1.04)
      const life = rand(0.95, 1.45)
      threads.push({
        x, y,
        rx: dx * reach,
        // Thrown a little upwards, so the threads arch before they hang
        ry: (-v * 0.92 - 0.2) * reach,
        drag: 3.4,
        fall: radius * rand(0.62, 0.8),
        sway: rand(-3, 3),
        age: -rand(0, 0.03),
        life,
        trail: rand(0.75, 1.1),
        width: (1.05 + near * 0.35) * (sparse ? 1.2 : 1),
        level: 0.72 + near * 0.28,
        shed: sparse ? 6 : 9,
        carry: Math.random(),
        paint,
      })
    }
    flashes.push(
      { x, y, radius: Math.min(radius * 1.9, y), age: 0, life: 0.3, soft: false, paint },
      { x, y, radius: radius * 0.8, age: 0, life: 0.7, soft: false, paint },
    )
  }

  function spray(x: number, y: number, radius: number, count: number, paint: Paint) {
    const turn = rand(0, Math.PI * 2)
    for (let i = 0; i < count && threads.length < MAX_THREADS; i++) {
      const a = turn + (i / count) * Math.PI * 2 + rand(-0.1, 0.1)
      const reach = radius * (i % 2 ? rand(0.62, 0.74) : rand(0.92, 1.05))
      threads.push({
        x: x + Math.cos(a) * radius * 0.3,
        y: y + Math.sin(a) * radius * 0.3,
        rx: Math.cos(a) * reach,
        ry: Math.sin(a) * reach - radius * 0.12,
        drag: 7,
        fall: radius * 0.9,
        sway: 0,
        age: -rand(0, 0.02),
        life: rand(0.32, 0.46),
        trail: rand(0.2, 0.28),
        width: i % 2 ? 1 : 1.3,
        level: 1,
        shed: 5,
        carry: Math.random(),
        paint,
      })
    }
    flashes.push({ x, y, radius: radius * 1.3, age: 0, life: 0.22, soft: false, paint })
  }

  /** Gathers the pieces of a thread, and lets its glints go */
  function drawThread(t: Thread, dt: number) {
    const head = Math.min(t.age, t.life)
    const tail = Math.max(0, t.age - t.trail)
    const segments = sparse ? 10 : SEGMENTS
    const step = (head - tail) / segments
    place(t, tail, t.age - tail)
    let x = px
    let y = py
    for (let i = 1; i <= segments; i++) {
      const s = tail + step * i
      const since = t.age - s
      const cool = since / t.trail
      const burn = s / t.life
      place(t, s, since)
      // Bright at the head, dimmer as the star burns down and as the light it left cools
      const a = (1 - cool) ** 1.15 * (1 - 0.4 * burn * burn) * t.level
      if (a > 0.01) {
        const shade = Math.max(1, Math.round(Math.min(1, a * (dark ? 0.95 : 1)) * SHADES))
        const wide = Math.max(1, Math.round(t.width * (0.45 + 0.75 * (1 - cool)) * WIDTHS))
        const hue = Math.min(RAMP - 1, ((cool * 0.65 + burn * 0.45) * RAMP) | 0)
        gather(t.paint.lines, (wide * 64 + shade) * RAMP + hue).push(x, y, px, py)
      }
      x = px
      y = py
    }
    // Glints fall out of the whole thread, most of them once it hangs
    t.carry += dt * t.shed * Math.min(1, t.age / 0.5)
    while (t.carry >= 1) {
      t.carry--
      const s = rand(tail, head)
      place(t, s, t.age - s)
      glint(px + rand(-1.2, 1.2), py + rand(-1.2, 1.2), rand(-5, 5), rand(6, 24), rand(0.14, 0.3 + t.trail * 0.25), rand(0.5, 1), rand(0, 0.5), t.paint)
    }
  }

  function drawHead(ctx: CanvasRenderingContext2D, t: Thread) {
    const a = (1 - t.age / t.life) ** 0.7 * t.level
    place(t, t.age, 0)
    if (dark) return light(ctx, t.paint, px, py, 5.5 * t.width, a)
    ctx.globalAlpha = a
    ctx.fillStyle = t.paint.ramp[0]!
    ctx.beginPath()
    ctx.arc(px, py, t.width * 0.95, 0, Math.PI * 2)
    ctx.fill()
  }

  function drawRocket(ctx: CanvasRenderingContext2D, r: Rocket, dt: number) {
    const t = Math.min(1, r.age / r.life)
    const at = (u: number) => {
      const rise = 1 - (1 - u) ** 2.2
      px = r.x + (r.tx - r.x) * u + Math.sin(u * 15 + r.phase) * 1.1 * u
      py = r.y + (r.ty - r.y) * rise
    }
    // The charge burns out just before the top: a dark beat before the shell opens
    const burn = 1 - clamp((t - 0.8) / 0.17, 0, 1)
    const from = Math.max(0, t - 0.34)
    at(from)
    let x = px
    let y = py
    for (let i = 1; i <= 10; i++) {
      const f = i / 10
      at(from + (t - from) * f)
      ctx.globalAlpha = f * f * burn * 0.9
      ctx.strokeStyle = r.paint.ramp[((1 - f) * 0.8 * RAMP) | 0]!
      ctx.lineWidth = 0.5 + 1.4 * f
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(px, py)
      ctx.stroke()
      x = px
      y = py
    }
    light(ctx, r.paint, x, y, dark ? 11 : 7, burn)
    r.carry += dt * 90 * burn
    while (r.carry >= 1) {
      r.carry--
      glint(x + rand(-0.8, 0.8), y + rand(0, 4), rand(-9, 9), rand(14, 50), rand(0.2, 0.55), rand(0.45, 0.85), rand(0.2, 0.8), r.paint)
    }
  }

  function drawGlints(ctx: CanvasRenderingContext2D, dt: number) {
    for (let i = 0; i < glintCount; i++) {
      const g = glints[i]!
      g.age += dt
      if (g.age > g.life) {
        glintCount--
        glints[i] = glints[glintCount]!
        glints[glintCount] = g
        i--
        continue
      }
      g.x += g.vx * dt
      g.y += g.vy * dt
      const t = g.age / g.life
      const a = Math.sin(Math.PI * Math.sqrt(t)) * (Math.random() < 0.25 ? 0.3 : 1)
      const shade = Math.round(a * SHADES)
      if (shade) gather(g.paint.dots, shade * RAMP + ((g.hue + t * 0.4) * RAMP | 0)).push(g.x, g.y, g.size * (dark ? 0.8 : 1))
      if (dark && g.size > 0.72) light(ctx, g.paint, g.x, g.y, g.size * 5, a * 0.8)
    }
    for (const paint of paints.values()) fillDots(ctx, paint)
  }

  function draw(ctx: CanvasRenderingContext2D, dt: number) {
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, width, height)
    if (dark) ctx.globalCompositeOperation = 'lighter'
    // Butt caps: round ones would overlap and bead the threads
    ctx.lineCap = 'butt'

    for (const f of flashes) {
      f.age += dt
      const t = f.age / f.life
      if (t < 0 || t > 1) continue
      const a = f.soft ? Math.sin(Math.PI * t) * 0.8 : (1 - t) ** 2.4
      light(ctx, f.paint, f.x, f.y, f.radius * (f.soft ? 0.75 + 0.25 * t : 0.7 + 0.3 * Math.sqrt(t)), a * (dark ? 1 : 0.5))
    }
    for (const r of rockets) {
      r.age += dt
      if (r.age < 0) continue
      if (r.age >= r.life) open(r.tx, r.ty, r.shell, r.paint)
      else drawRocket(ctx, r, dt)
    }
    for (const t of threads) {
      t.age += dt
      if (t.age > 0 && t.age < t.life + t.trail) drawThread(t, dt)
    }
    for (const paint of paints.values()) strokeLines(ctx, paint)
    for (const t of threads) if (t.age > 0 && t.age < t.life) drawHead(ctx, t)
    drawGlints(ctx, dt)
    bloom?.apply(ctx, width, height, dark, 1)

    sweep(flashes, f => f.age <= f.life)
    sweep(rockets, r => r.age < r.life)
    sweep(threads, t => t.age < t.life + t.trail)
    return flashes.length + rockets.length + threads.length + glintCount > 0
  }

  function tick(now: number) {
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    if (sparse && now - last < 12) return void (raf = requestAnimationFrame(tick))
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
    last = now
    // The wrapper can grow or shrink on the same press, e.g. with a new label
    if (cv.clientWidth !== laidOut || scaleOf(cv) !== zoom) sizeCanvas(cv)
    const busy = draw(ctx, dt)
    fade.apply(ctx)
    if (busy) raf = requestAnimationFrame(tick)
    else stop()
  }

  function start() {
    active.value = true
    if (raf) return
    unwatch = watchPace()
    last = performance.now()
    raf = requestAnimationFrame(tick)
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    unwatch = void unwatch?.()
    sight?.()
    sight = undefined
    threads = []
    rockets = []
    flashes = []
    glints = []
    glintCount = 0
    paints = new Map()
    bloom?.release()
    bloom = undefined
    fade.reset()
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  function launch(x: number, y: number, tx: number, ty: number, shell: Shell, paint: Paint, delay: number) {
    const life = clamp(0.36 + (y - ty) / 520, 0.4, 0.8)
    rockets.push({ x, y, tx, ty, age: -delay, life, phase: rand(0, 6), carry: 0, paint, shell })
  }

  /**
   * Fires fireworks. `origin` is in client coordinates: a rocket launches from the element's top edge above it
   * (from the top centre without one), a pop opens right there (at the element's centre without one).
   */
  function trigger(origin?: FireworksOrigin, burst: FireworksBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    if (!raf) sparse = levelOf(FIREWORKS_SUPPORT) !== 'full'
    const opts = toValue(options)
    const preset = burst.preset ?? 'rocket'
    const intensity = clamp(burst.intensity ?? opts.intensity ?? 1, 0, 2)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const host = cv.parentElement ?? el
    dark = isDark(host)
    const css = burst.color ?? opts.color ?? 'var(--ui-primary)'
    const fallback = { r: 96, g: 165, b: 250 }
    const paint = paintOf(resolveColor(host, css) ?? fallback)
    bloom ??= createBloom(sparse)

    const hostRect = sizeCanvas(cv)
    const rect = rectOf(el, zoom)
    const ox = rect.left - hostRect.left
    const oy = rect.top - hostRect.top
    const from = origin && pointOf(origin, zoom)
    const at = from ? { x: from.x - hostRect.left, y: from.y - hostRect.top } : undefined
    // The part of the canvas that is on screen, so no shell opens out of sight
    const clip = fade.room(cv)
    const left = Math.max(clip.left, -hostRect.left)
    const right = Math.min(clip.right, window.innerWidth / zoom - hostRect.left)
    const top = Math.min(Math.max(0, -hostRect.top), Math.max(0, oy - 60))
    const room = Math.max(24, oy - top)
    const size = 0.75 + 0.25 * intensity

    if (preset === 'pop') {
      const x = at?.x ?? ox + rect.width / 2
      const y = at?.y ?? oy + rect.height / 2
      const radius = 34 * size
      if (reduced) flashes.push({ x, y, radius: radius * 1.6, age: 0, life: 0.5, soft: true, paint })
      else spray(x, y, radius, Math.max(8, Math.round(9 * intensity) * 2), paint)
    }
    else if (preset === 'celebrate') {
      const list = opts.palette?.length ? opts.palette : [css, 'var(--ui-warning)', 'var(--ui-success)', 'var(--ui-error)']
      const colors = list.map(c => paintOf(resolveColor(host, c) ?? fallback))
      const shells = clamp(Math.round(5 * intensity), 3, 7)
      for (let i = 0; i < shells; i++) {
        // The tall one in the middle opens last; the others alternate sides
        const main = i === shells - 1
        const side = main ? 0 : (i % 2 ? 1 : -1) * (1 - Math.floor(i / 2) / Math.ceil(shells / 2) * 0.9)
        const radius = Math.min((main ? 74 : rand(40, 50)) * size, room * (main ? 0.42 : 0.3))
        const tx = clamp(ox + rect.width / 2 + side * rect.width * 0.5 + rand(-8, 8), left + radius * 0.7, right - radius * 0.7)
        const ty = Math.max(top + radius * 1.1, oy - room * (main ? 0.6 : rand(0.4, 0.62)))
        const p = colors[(i + (main ? 0 : 1)) % colors.length]!
        const delay = main ? (shells - 1) * 0.17 + 0.12 : i * 0.17
        if (reduced) flashes.push({ x: tx, y: ty, radius: Math.min(radius * 1.7, ty), age: -delay, life: 0.8, soft: true, paint: p })
        else launch(ox + rect.width * (0.5 + side * 0.34), oy + 2, tx, ty, { radius, count: Math.round((main ? 58 : 32) * (0.4 + 0.6 * intensity)) }, p, delay)
      }
    }
    else {
      const x = at ? clamp(at.x, ox + 6, ox + rect.width - 6) : ox + rect.width / 2
      const radius = Math.min(66 * size, room * 0.42)
      const tx = clamp(x + rand(-12, 12), left + radius * 0.8, right - radius * 0.8)
      const ty = Math.max(top + radius * 1.1, oy - room * 0.6)
      if (reduced) flashes.push({ x: tx, y: ty, radius: Math.min(radius * 1.7, ty), age: 0, life: 0.8, soft: true, paint })
      else launch(x, oy, tx, ty, { radius, count: Math.round(58 * (0.4 + 0.6 * intensity)) }, paint, 0)
    }
    // Out of view it ends at once
    sight ??= watchOnScreen(cv, on => on || stop())
    start()
  }

  onBeforeUnmount(stop)

  return { trigger, stop, active }
}
