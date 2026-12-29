import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { watchOnScreen } from '../../../motion'
import { createClipFade } from '../clip'
import { densityOf, pointOf, rectOf, scaleOf } from '../space'
import { FIREWORKS_SUPPORT } from './support'
import type { FireworksBurst, FireworksOptions, FireworksOrigin, FireworksPreset } from './useFireworks'

interface Rgb { r: number, g: number, b: number }
interface Paint {
  glow: HTMLCanvasElement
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
  return { glow: radial(false), point: radial(true), streak }
}

// Integrate linear drag analytically so the trails follow the same path at every refresh rate.
const travel = (drag: number, t: number) => drag ? (1 - Math.exp(-drag * t)) / drag : t
const yAt = (p: Star, t: number) => p.y + p.vy * travel(p.drag, t) + p.gravity * t * t / 2
const xAt = (p: Star, t: number) => p.x + p.vx * travel(p.drag, t)

/** A chrysanthemum that opens in two pulses, long coloured rays around a smaller burst of champagne sparks */
export function useChrysanthemumFireworks(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FireworksOptions> = {},
) {
  const active = ref(false)
  const fade = createClipFade()
  const stars: Star[] = []
  const flashes: Flash[] = []
  let raf = 0
  let sight: (() => void) | undefined
  let dark = true
  let dpr = 1
  let last = 0
  /** A slow device gets fewer and larger stars on a coarser canvas; decided per show */
  let sparse = false
  let unwatch: (() => void) | undefined

  function star(paint: Paint, start: number, x: number, y: number, vx: number, vy: number,
    drag: number, gravity: number, life: number, size: number, tail = 0) {
    if (sparse) size *= 1.2
    const p = { paint, start, x, y, vx, vy, drag, gravity, life, size, tail, phase: rand(0, TAU) }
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
    const sparks = sparse ? 14 : 24
    for (let i = 0; i < sparks; i++) {
      const t = flight * (i + Math.random()) / sparks
      star(paint, start + t, xAt(p, t), yAt(p, t), rand(-22, 22), rand(-8, 40),
        4, 56, rand(0.12, 0.36), rand(0.34, 0.78))
    }
    return start + flight
  }

  function chrysanthemum(paint: Paint, gold: Paint, start: number, x: number, y: number,
    radius: number, intensity: number, pop: boolean) {
    const spin = rand(0, TAU)
    const drag = pop ? 7 : 4.1
    const gravity = pop ? 58 : 48
    const rays = Math.round(((pop ? 8 : 13) + intensity * (pop ? 6 : 16)) * (sparse ? 0.75 : 1))
    flash(paint, start, x, y, radius, pop ? 0.18 : 0.46)
    for (let i = 0; i < rays; i++) {
      const angle = spin + (i + rand(-0.3, 0.3)) * TAU / rays
      const dx = Math.cos(angle)
      const dy = Math.sin(angle)
      const v = radius * drag * rand(0.78, 1.07)
      const offset = pop ? 11 : 0
      const life = pop ? rand(0.28, 0.46) : rand(0.8, 1.27)
      const p = star(paint, start + rand(0, 0.025), x + dx * offset, y + dy * offset,
        dx * v, dy * v, drag, gravity, life, rand(0.91, 1.42), pop ? 0.09 : 0.255)
      if (pop) continue
      // Small fragments separate from each ray as its head cools.
      for (let j = 0; j < (sparse ? 2 : 4); j++) {
        const t = rand(0.09, 0.6)
        star(j === 0 ? gold : paint, p.start + t, xAt(p, t), yAt(p, t),
          rand(-12, 12), rand(-8, 12), 2, gravity, rand(0.18, 0.49), rand(0.38, 0.82))
      }
    }

    const delay = pop ? 0.045 : 0.135
    flash(gold, start + delay, x, y, radius * 0.46, 0.23)
    for (let i = 0; i < rays; i++) {
      const a = i * 2.4 + spin
      const v = rand(0.24, 0.63) * radius * drag * 1.4
      const inset = pop ? 11 : 0
      star(i % 3 ? gold : paint, start + delay + rand(0, 0.045), x + inset * Math.cos(a), y + inset * Math.sin(a),
        Math.cos(a) * v, Math.sin(a) * v, drag * 1.4, gravity,
        pop ? rand(0.17, 0.32) : rand(0.42, 0.88), rand(0.61, 1.1), pop ? 0.05 : 0.115)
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
    if (dark && !sparse && p.size > 1.1) {
      const r = radius * 2.35
      ctx.globalAlpha = alpha * 0.19
      ctx.drawImage(p.paint.glow, x - r, y - r, 2 * r, 2 * r)
    }
    if (p.tail) {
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
    if (sparse && now - last < 12) return void (raf = requestAnimationFrame(tick))
    last = now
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
    fade.apply(ctx)
    if (stars.length || flashes.length) raf = requestAnimationFrame(tick)
    else stop()
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    unwatch = void unwatch?.()
    sight?.()
    sight = undefined
    stars.length = flashes.length = 0
    fade.reset()
    active.value = false
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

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
    const theme = (value: string) => paintOf(resolveColor(host, value) ?? { r: 96, g: 165, b: 250 }, dark)
    const zoom = scaleOf(cv)
    const bounds = rectOf(cv, zoom)
    const rect = rectOf(el, zoom)
    const left = rect.left - bounds.left
    const top = Math.max(0, rect.top - bounds.top)
    const w = rect.width
    const from = origin && pointOf(origin, zoom)
    const x = from ? from.x - bounds.left : left + w / 2
    const y = from ? from.y - bounds.top : top + rect.height / 2
    const size = 0.76 + 0.24 * intensity
    const room = fade.room(cv)
    dpr = densityOf(zoom, sparse ? 1.5 : 3)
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
      const gold = theme(dark ? '#ffb047' : '#f27c16')
      if (preset === 'pop') {
        chrysanthemum(theme(css), gold, now, x, y, 26 * size, intensity, true)
      }
      else if (preset === 'celebrate') {
        const palette = opts.palette?.length ? opts.palette : [css, 'var(--ui-warning)', 'var(--ui-success)', 'var(--ui-error)']
        const slots = [0.14, 0.84, 0.39, 0.64]
        for (let i = 0; i < slots.length; i++) {
          const f = slots[i]!
          const paint = theme(palette[i % palette.length]!)
          const radius = Math.min((i < 2 ? 36 : 43) * size, top * 0.35)
          const tx = clamp(left + w * f + (f - 0.5) * 55, room.left + radius, room.right - radius)
          const ty = Math.max(radius + 5, top * (i % 2 ? 0.49 : 0.61))
          const at = launch(paint, now + i * 0.155, left + w * (0.25 + 0.5 * f), top, tx, ty)
          chrysanthemum(paint, gold, at, tx, ty, radius, intensity * 0.68, false)
        }
      }
      else {
        const paint = theme(css)
        const radius = Math.min(56 * size, top * 0.46)
        const sx = clamp(x, left, left + w)
        const tx = clamp(sx + rand(-10, 10), room.left + radius, room.right - radius)
        const ty = Math.max(radius + 3, top * 0.44)
        const at = launch(paint, now, sx, top, tx, ty)
        chrysanthemum(paint, gold, at, tx, ty, radius, intensity, false)
      }
    }
    active.value = true
    // Out of view it ends at once
    sight ??= watchOnScreen(cv, on => on || stop())
    if (!raf) {
      unwatch = watchPace()
      raf = requestAnimationFrame(tick)
    }
  }

  onBeforeUnmount(stop)
  return { trigger, stop, active }
}
