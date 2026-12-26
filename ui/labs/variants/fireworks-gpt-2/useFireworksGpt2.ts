import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

export interface FireworksGpt2Options {
  /** Any CSS colour, `var(--ui-primary)` included */
  color?: string
  /** Colours for the bursts of `celebrate`; the first one defaults to `color` */
  palette?: string[]
  /** Scales the number of stars and the size of the bursts, 0–2 */
  intensity?: number
}

export interface FireworksGpt2Origin {
  x: number
  y: number
}

export type FireworksGpt2Preset = 'rocket' | 'pop' | 'celebrate'

export interface FireworksGpt2Burst {
  preset?: FireworksGpt2Preset
  /** Colour for this burst only; defaults to the options' colour */
  color?: string
  /** Another element under the same canvas to launch from; defaults to the composable's target */
  target?: HTMLElement
  /** Intensity for this burst only, 0–2 */
  intensity?: number
}

interface Rgb { r: number, g: number, b: number }
interface Paint {
  glow: HTMLCanvasElement
  line: string
  point: HTMLCanvasElement
  streak: HTMLCanvasElement
}

interface Star {
  paint: Paint
  x: number
  y: number
  vx: number
  vy: number
  drag: number
  gravity: number
  start: number
  life: number
  size: number
  tail: number
  wind: number
  phase: number
}

interface Flash {
  paint: Paint
  x: number
  y: number
  radius: number
  start: number
  life: number
  soft: boolean
}

const TAU = Math.PI * 2
const MAX_STARS = 1400
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max))
const WHITE: Rgb = { r: 255, g: 255, b: 255 }
const BLACK: Rgb = { r: 0, g: 0, b: 0 }

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
const rgba = (c: Rgb, a: number) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${Math.max(0, Math.min(1, a)).toFixed(3)})`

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
  c.canvas.width = c.canvas.height = 1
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

function paintOf(tint: Rgb, dark: boolean): Paint {
  const color = dark ? tint : mix(tint, BLACK, 0.13)
  const core = dark ? mix(tint, WHITE, 0.92) : mix(color, BLACK, 0.12)
  function radial(point: boolean) {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 64
    const ctx = cv.getContext('2d')!
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    if (point) {
      g.addColorStop(0, rgba(core, 1))
      g.addColorStop(dark ? 0.11 : 0.2, rgba(core, 1))
      g.addColorStop(0.26, rgba(color, dark ? 0.78 : 0.58))
      g.addColorStop(0.48, rgba(color, dark ? 0.25 : 0.03))
    }
    else {
      g.addColorStop(0, rgba(color, 1))
      g.addColorStop(0.3, rgba(color, 0.46))
    }
    g.addColorStop(0.72, rgba(color, point ? 0.045 : 0.065))
    g.addColorStop(1, rgba(color, 0))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
    return cv
  }

  // Bake the taper and the hot spine once per colour.
  const streak = document.createElement('canvas')
  streak.width = 96
  streak.height = 32
  const ctx = streak.getContext('2d')!
  const spine = ctx.createLinearGradient(0, 0, 0, 32)
  spine.addColorStop(0, rgba(color, 0))
  spine.addColorStop(0.34, rgba(color, dark ? 0.45 : 0.12))
  spine.addColorStop(0.5, rgba(core, 1))
  spine.addColorStop(0.66, rgba(color, dark ? 0.45 : 0.12))
  spine.addColorStop(1, rgba(color, 0))
  ctx.fillStyle = spine
  ctx.fillRect(0, 0, 96, 32)
  ctx.globalCompositeOperation = 'destination-in'
  const taper = ctx.createLinearGradient(0, 0, 96, 0)
  taper.addColorStop(0, 'transparent')
  taper.addColorStop(1, 'black')
  ctx.fillStyle = taper
  ctx.beginPath()
  ctx.moveTo(0, 16)
  ctx.lineTo(96, 0)
  ctx.lineTo(96, 32)
  ctx.fill()
  return { line: rgba(color, 1), glow: radial(false), point: radial(true), streak }
}

// Integrate linear drag analytically so the trails follow the same path at every refresh rate.
const travel = (drag: number, t: number) => drag ? (1 - Math.exp(-drag * t)) / drag : t
const yAt = (p: Star, t: number) => p.y + p.vy * travel(p.drag, t) + p.gravity * t * t / 2
const xAt = (p: Star, t: number) => p.x + p.vx * travel(p.drag, t) + p.wind * t * t

export function useFireworksGpt2(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FireworksGpt2Options> = {},
) {
  const active = ref(false)
  const stars: Star[] = []
  const flashes: Flash[] = []
  let raf = 0
  let dark = true
  let dpr = 1

  function star(paint: Paint, start: number, x: number, y: number, vx: number, vy: number,
    drag: number, gravity: number, life: number, size: number, tail = 0, wind = 0) {
    const p = { paint, start, x, y, vx, vy, drag, gravity, life, size, tail, wind, phase: rand(0, TAU) }
    if (stars.length < MAX_STARS) stars.push(p)
    return p
  }

  function flash(paint: Paint, start: number, x: number, y: number, radius: number, life: number, soft = false) {
    if (flashes.length < 48) flashes.push({ paint, start, x, y, radius, life, soft })
  }

  function launch(paint: Paint, start: number, x: number, y: number, tx: number, ty: number) {
    const flight = clamp(Math.sqrt(Math.max(0, y - ty) / 850), 0.16, 0.38)
    const v = (ty - y) / flight
    const p = star(paint, start, x, y, (tx - x) / flight, v * 1.78, 0, -1.56 * v / flight, flight, 1.6, 0.11)
    flash(paint, start, x, y, 21, 0.19)
    for (let i = 0; i < 24; i++) {
      const t = flight * (i + Math.random()) / 24
      star(paint, start + t, xAt(p, t), yAt(p, t), rand(-22, 22), rand(-8, 40),
        4, 56, rand(0.12, 0.36), rand(0.34, 0.78))
    }
    return start + flight
  }

  function willow(paint: Paint, gold: Paint, start: number, x: number, y: number,
    radius: number, intensity: number, pop: boolean) {
    const count = Math.round(pop ? 6 + intensity * 5 : 10 + intensity * 10)
    const wind = rand(-14, 14)
    flash(paint, start, x, y, radius * 0.9, pop ? 0.18 : 0.46)
    for (let i = 0; i < count; i++) {
      const angle = ((i + rand(0.1, 0.9)) / count - 0.5) * 2.95
      const depth = i % 3 === 1 ? rand(0.44, 0.72) : rand(0.87, 1.08)
      const reach = radius * depth
      const drag = pop ? 6 : 3.65
      const vx = Math.sin(angle) * reach * drag * 1.22
      const vy = -Math.cos(angle) * reach * drag * (pop ? 1.1 : 1.38)
      const gravity = radius * (pop ? 6 : 2.25)
      const life = (pop ? rand(0.36, 0.54) : rand(1.02, 1.38)) * (1 - 0.21 * Math.abs(angle))
      const p = star(paint, start + rand(0, 0.06), x, y, vx, vy, drag, gravity, life,
        rand(0.95, 1.45), pop ? 0.085 : 0.43, wind)
      // Shed fine gold grains along the arc. They slow down faster than the parent.
      const grains = pop ? 5 : 15
      for (let j = 0; j < grains; j++) {
        const t = life * ((j + Math.random()) / grains) ** 1.3
        const k = Math.exp(-drag * t)
        star(j % 4 ? gold : paint, p.start + t, xAt(p, t), yAt(p, t),
          vx * k * 0.18 + rand(-7, 7), (vy * k + gravity * t) * 0.24 + rand(-6, 6),
          5, gravity * 0.67, (pop ? 0.5 : 1) * rand(0.24, 0.56),
          rand(0.46, 0.94), 0, wind)
      }
    }
  }

  function drawStar(ctx: CanvasRenderingContext2D, p: Star, t: number) {
    const age = t / p.life
    const x = xAt(p, t)
    const y = yAt(p, t)
    const twinkle = 0.5 + 0.5 * Math.sin(p.phase + t * (26 + p.phase * 4))
    const fade = p.drag === 0 ? 1 : Math.min(1, (1 - age) * 2.55)
    const ignite = p.drag && p.tail ? Math.min(1, 0.4 + t * 10) : 1
    const alpha = ignite * fade * (1 - age * (1 - twinkle) * 0.77)
    const radius = p.size * (1 - age * 0.24) * 5.2
    if (dark && p.size > 1.1) {
      const r = radius * 2.35
      ctx.globalAlpha = alpha * 0.19
      ctx.drawImage(p.paint.glow, x - r, y - r, 2 * r, 2 * r)
    }
    if (p.wind && p.tail) {
      // Layer progressively shorter strands to fade the tail around the bend.
      ctx.strokeStyle = p.paint.line
      for (let pass = 1; pass <= 3; pass++) {
        const span = Math.min(t, p.tail / pass)
        ctx.beginPath()
        ctx.moveTo(x, y)
        for (let i = 1; i <= 10; i++) {
          const s = t - i * span / 10
          ctx.lineTo(xAt(p, s), yAt(p, s))
        }
        ctx.lineWidth = pass === 1 ? 2.5 : 1.15
        ctx.globalAlpha = alpha * (pass === 1 ? 0.09 : 0.26)
        ctx.stroke()
      }
    }
    else if (p.tail) {
      const back = Math.max(0, t - p.tail)
      const dx = x - xAt(p, back)
      const dy = y - yAt(p, back)
      const length = Math.sqrt(dx * dx + dy * dy)
      if (length > 0.5) {
        const c = dpr * dx / length
        const s = dpr * dy / length
        ctx.setTransform(c, s, -s, c, dpr * x, dpr * y)
        ctx.globalAlpha = alpha
        ctx.drawImage(p.paint.streak, -length, -radius * 0.65, length, radius * 1.3)
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      }
    }
    ctx.globalAlpha = alpha
    ctx.drawImage(p.paint.point, x - radius, y - radius, 2 * radius, 2 * radius)
  }

  function tick(now: number) {
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    ctx.clearRect(0, 0, cv.width / dpr, cv.height / dpr)
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
    const time = now / 1000
    let write = 0
    for (let i = 0; i < flashes.length; i++) {
      const f = flashes[i]!
      const t = (time - f.start) / f.life
      if (t >= 1) continue
      flashes[write++] = f
      if (t < 0) continue
      const r = f.radius * (f.soft ? 1 : 0.7 + 0.3 * t)
      ctx.globalAlpha = (dark ? 0.65 : 0.34) * (f.soft ? Math.sin(Math.PI * t) : (1 - t) ** 2)
      ctx.drawImage(f.paint.glow, f.x - r, f.y - r, r * 2, r * 2)
    }
    flashes.length = write
    write = 0
    for (let i = 0; i < stars.length; i++) {
      const p = stars[i]!
      const t = time - p.start
      if (t >= p.life) continue
      stars[write++] = p
      if (t >= 0) drawStar(ctx, p, t)
    }
    stars.length = write
    ctx.globalAlpha = 1
    if (stars.length || flashes.length) raf = requestAnimationFrame(tick)
    else stop()
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    stars.length = flashes.length = 0
    active.value = false
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  function trigger(origin?: FireworksGpt2Origin, burst: FireworksGpt2Burst = {}) {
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
    const theme = (value: string) => paintOf(resolveColor(host, value) ?? { r: 96, g: 165, b: 250 }, dark)
    const bounds = cv.getBoundingClientRect()
    const rect = el.getBoundingClientRect()
    const left = rect.left - bounds.left
    const top = Math.max(0, rect.top - bounds.top)
    const w = rect.width
    const x = origin ? origin.x - bounds.left : left + w / 2
    const y = origin ? origin.y - bounds.top : top + rect.height / 2
    const size = 0.76 + 0.24 * intensity
    dpr = Math.min(window.devicePixelRatio || 1, 3)
    const width = Math.round(bounds.width * dpr)
    const height = Math.round(bounds.height * dpr)
    if (cv.width !== width || cv.height !== height) {
      cv.width = width
      cv.height = height
    }
    cv.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0)
    const now = performance.now() / 1000
    if (reduced) {
      if (preset === 'pop') flash(theme(css), now, x, y, 25, 0.42, true)
      else flash(theme(preset === 'celebrate' ? opts.palette?.[0] ?? css : css), now,
        preset === 'celebrate' ? left + w / 2 : clamp(x, left, left + w), top, 42, 0.55, true)
    }
    else {
      const gold = theme(dark ? '#ffb444' : '#f88800')
      if (preset === 'pop') {
        willow(theme(css), gold, now, x, y, 34 * size, intensity, true)
      }
      else if (preset === 'celebrate') {
        const palette = opts.palette?.length ? opts.palette : [css, 'var(--ui-warning)', 'var(--ui-success)', 'var(--ui-error)']
        for (let i = 0; i < 4; i++) {
          const side = i % 2 ? 1 : -1
          const f = side * (i < 2 ? 0.36 : 0.13)
          const paint = theme(palette[i % palette.length]!)
          const radius = Math.min((i < 2 ? 39 : 46) * size, top * 0.37)
          const tx = clamp(left + w / 2 + f * (w + 24), radius * 1.4, bounds.width - radius * 1.4)
          const ty = Math.max(radius * 1.15 + 4, top * (i < 2 ? 0.66 : 0.53))
          const at = launch(paint, now + (i < 2 ? 0 : 0.33) + (i % 2) * 0.075,
            left + w * (0.5 + f * 0.45), top, tx, ty)
          willow(paint, gold, at, tx, ty, radius, intensity * 0.5, false)
        }
      }
      else {
        const paint = theme(css)
        const radius = Math.min(60 * size, top * 0.52)
        const sx = clamp(x, left, left + w)
        const tx = clamp(sx + rand(-9, 9), radius * 1.4, bounds.width - radius * 1.4)
        const ty = Math.max(radius * 1.15 + 5, top * 0.635)
        const at = launch(paint, now, sx, top, tx, ty)
        willow(paint, gold, at, tx, ty, radius, intensity, false)
      }
    }
    active.value = true
    if (!raf) raf = requestAnimationFrame(tick)
  }

  onBeforeUnmount(stop)
  return { trigger, stop, active }
}
