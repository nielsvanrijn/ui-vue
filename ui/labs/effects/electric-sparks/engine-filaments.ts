import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { watchOnScreen } from '../../../motion'
import { shade, type Bytes } from '../shades'
import { pointOf, rectOf, scaleOf } from '../space'
import { createPace } from './pace'
import type { SparksBurst, SparksOptions, SparksOrigin, SparksPreset } from './useSparks'

interface Paint { css: string, dark: boolean, body: string, core: string, glow: CanvasGradient }
interface Rim { el: HTMLElement, x: number, y: number, w: number, h: number, r: number, length: number }
interface Field { rim: Rim, paint: Paint, level: number, carry: number, time: number, reduced: boolean }
interface Timed { age: number, life: number, paint: Paint }
interface Flash extends Timed { rim: Rim, x: number, y: number, point: boolean, quiet: boolean, shake?: Animation }
interface Spark extends Timed { x: number, y: number, vx: number, vy: number, size: number, gravity: number }

const random = (a: number, b: number) => a + Math.random() * (b - a)
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const tau = Math.PI * 2

// Keep the relative hue shift in the falloff, away from the white core.
function palette(ctx: CanvasRenderingContext2D, host: HTMLElement, css: string): Paint {
  const probe = document.createElement('span')
  probe.hidden = true
  host.appendChild(probe)
  const resolve = (value: string) => {
    probe.style.color = value
    return getComputedStyle(probe).color
  }
  const bg = getComputedStyle(host).getPropertyValue('--ui-bg')
  const sample = document.createElement('canvas')
  sample.width = sample.height = 1
  const pixel = sample.getContext('2d')!
  const paint = (value: string) => {
    pixel.clearRect(0, 0, 1, 1)
    pixel.fillStyle = value
    pixel.fillRect(0, 0, 1, 1)
    return [...pixel.getImageData(0, 0, 1, 1).data.slice(0, 3)] as Bytes
  }
  const rgb = paint(resolve(bg))
  const dark = bg ? rgb[0] * 0.21 + rgb[1] * 0.72 + rgb[2] * 0.07 < 128 : matchMedia('(prefers-color-scheme: dark)').matches
  const base = resolve(css)
  const body = dark ? base : resolve(`color-mix(in oklab, ${base} 90%, black)`)
  const core = resolve(`color-mix(in oklab, ${base} ${dark ? '19%, white' : '74%, black'})`)
  const plain = paint(base)
  const halo = shade(plain, l => l, c => c, dark ? 26 : 12)
  probe.remove()
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  glow.addColorStop(0, body)
  glow.addColorStop(0.18, `rgb(${plain.join(' ')} / 0.62)`)
  glow.addColorStop(0.48, `rgb(${halo.join(' ')} / 0.24)`)
  glow.addColorStop(1, `rgb(${halo.join(' ')} / 0.001)`)
  return { css, dark, body, core, glow }
}

/** Pairs of plasma filaments rise from the rim, twist around one another and snap back into showers of sparks */
export function useFilamentSparks(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<SparksOptions> = {},
) {
  const active = ref(false)
  const pace = createPace()
  const sparks: Spark[] = []
  const spare: Spark[] = []
  const flashes: Flash[] = []
  let charge: Field | undefined
  let progress: Field | undefined
  let ctx: CanvasRenderingContext2D
  let dpr = 1
  let zoom = 1
  let last = 0
  let raf = 0
  let sight: (() => void) | undefined
  let seen = true
  let dark = false
  let x = 0
  let y = 0
  let nx = 0
  let ny = 0

  // Walk the rounded perimeter by distance, keeping the outward normal.
  function edge(g: Rim, s: number) {
    const { w, h, r, length } = g
    const a = w - 2 * r
    const b = h - 2 * r
    const turn = r * Math.PI / 2
    let d = (s % length + length) % length
    const sign = d >= length / 2 ? -1 : 1
    if (sign < 0) d -= length / 2
    if (d <= a) {
      x = r + d
      y = 0
      nx = 0
      ny = -1
    }
    else if (d >= a + turn && d <= a + turn + b) {
      x = w
      y = r + d - a - turn
      nx = 1
      ny = 0
    }
    else {
      const top = d < a + turn
      const angle = (d - a - turn - (top ? 0 : b)) / (r || 1)
      nx = Math.cos(angle)
      ny = Math.sin(angle)
      x = w - r + nx * r
      y = (top ? r : h - r) + ny * r
    }
    x = g.x + (sign > 0 ? x : w - x)
    y = g.y + (sign > 0 ? y : h - y)
    nx *= sign
    ny *= sign
  }

  function nearest(g: Rim, px: number, py: number) {
    let best = 0
    let distance = Infinity
    for (let i = 0; i < 128; i++) {
      const s = i * g.length / 128
      edge(g, s)
      const dist = (x - px) ** 2 + (y - py) ** 2
      if (dist < distance) {
        best = s
        distance = dist
      }
    }
    return best
  }

  function prepare(el: HTMLElement, color?: string, field?: Field) {
    const cv = canvas.value
    if (!cv || typeof window === 'undefined') return
    const context = cv.getContext('2d')
    if (!context) return
    zoom = scaleOf(cv)
    const box = rectOf(el, zoom)
    const host = rectOf(cv, zoom)
    if (!box.width || !box.height || !host.width || !host.height) return
    ctx = context
    dpr = pace.density(cv, zoom)
    const w = Math.round(host.width * dpr)
    const h = Math.round(host.height * dpr)
    if (cv.width !== w) cv.width = w
    if (cv.height !== h) cv.height = h
    const css = color ?? toValue(options).color ?? 'var(--ui-primary)'
    if (!field || field.rim.el !== el || field.paint.css !== css) {
      const paint = palette(ctx, cv.parentElement ?? el, css)
      dark = paint.dark
      const rim = { el, x: 0, y: 0, w: 0, h: 0, r: 0, length: 0 }
      field = { rim, paint, level: 0, carry: 0, time: 0, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches }
    }
    const g = field.rim
    g.x = box.left - host.left
    g.y = box.top - host.top
    g.w = box.width
    g.h = box.height
    g.r = Math.min(g.w / 2, g.h / 2, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0)
    g.length = 2 * (g.w + g.h) + (tau - 8) * g.r
    return field
  }

  function light(p: Paint, px: number, py: number, radius: number, alpha: number, height = radius) {
    ctx.setTransform(dpr * radius, 0, 0, dpr * height, dpr * px, dpr * py)
    ctx.globalAlpha = clamp(alpha * (dark ? 1 : 0.58))
    ctx.fillStyle = p.glow
    ctx.fillRect(-1, -1, 2, 2)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  function stroke(color: string, width: number, alpha: number) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.globalAlpha = clamp(alpha)
    ctx.stroke()
  }

  function plasma(p: Paint, alpha: number, width = 1) {
    if (pace.light) {
      stroke(p.body, width * 6.5, alpha * (dark ? 0.17 : 0.11))
      stroke(p.body, width * 2.4, alpha * (dark ? 0.68 : 0.52))
    }
    else {
      stroke(p.body, width * 10, alpha * (dark ? 0.075 : 0.055))
      stroke(p.body, width * 4.5, alpha * (dark ? 0.21 : 0.13))
      stroke(p.body, width * 2.2, alpha * (dark ? 0.58 : 0.45))
    }
    stroke(p.core, width * (dark ? 1 : 1.22), alpha)
  }

  function outline(g: Rim, p: Paint, alpha: number, shift = 0) {
    ctx.beginPath()
    ctx.roundRect(g.x + shift, g.y, g.w, g.h, g.r)
    plasma(p, alpha)
  }

  function spark(paint: Paint, px: number, py: number, angle: number, speed: number, delay: number, gravity = 145) {
    const item = sparks.length >= 144 ? sparks.shift()! : spare.pop() ?? {} as Spark
    item.paint = paint
    item.x = px
    item.y = py
    item.vx = Math.cos(angle) * speed
    item.vy = Math.sin(angle) * speed
    item.size = random(0.8, 1.7)
    item.gravity = gravity
    item.age = -delay
    item.life = random(0.32, 0.68)
    sparks.push(item)
  }

  function shower(g: Rim, p: Paint, s: number, count: number, speed: number, delay: number) {
    edge(g, s)
    const angle = Math.atan2(ny, nx)
    for (let i = 0; i < count; i++) {
      spark(p, x, y, angle + random(-1.26, 1.26), speed * random(0.28, 1), delay + random(0, 0.04))
    }
  }

  function mote(a: Spark) {
    const t = a.age
    const k = Math.exp(-5 * t)
    const px = a.x + a.vx * (1 - k) / 5
    const py = a.y + a.vy * (1 - k) / 5 + a.gravity * t * t / 2
    const fade = 1 - t / a.life
    const heat = fade * (0.83 + 0.17 * Math.sin(t * 64 + a.vx))
    const size = a.size * (0.5 + fade * 0.5)
    light(a.paint, px, py, size * 4.6, heat * 0.78)
    ctx.beginPath()
    ctx.moveTo(px, py)
    ctx.lineTo(px - a.vx * k * 0.052, py - (a.vy * k + t * a.gravity) * 0.052)
    stroke(a.paint.body, size * 1.8, heat * 0.47)
    stroke(t < 0.17 ? a.paint.core : a.paint.body, size, heat * 1.4)
  }

  function meter(f: Field, dt: number) {
    const { rim: g, paint, level } = f
    const mid = g.w / 2 - g.r
    const len = g.length * level / 2
    const steps = Math.min(480, Math.ceil(len))
    ctx.beginPath()
    for (let i = -steps; i <= steps; i++) {
      edge(g, mid + len * i / steps)
      ctx.lineTo(x, y)
    }
    plasma(paint, 0.92)
    for (let dir = -1; dir <= 1; dir += 2) {
      edge(g, mid + len * dir)
      light(paint, x, y, 10, 0.9)
    }
    if (!f.reduced && level < 1) {
      f.carry += dt * 6
      if (f.carry >= 1) {
        f.carry--
        shower(g, paint, mid + (Math.random() < 0.5 ? len : -len), 1, 75, 0)
      }
    }
  }

  interface Loop extends Timed {
    rim: Rim
    start: number
    span: number
    height: number
    skew: number
    phase: number
    sparks: number
  }
  const arcs: Loop[] = []

  function loop(rim: Rim, paint: Paint, start: number, span: number, height: number, delay: number, count: number) {
    if (arcs.length >= 22) arcs.shift()
    arcs.push({
      rim, paint, start, span, height, age: -delay, life: random(0.25, 0.42),
      skew: random(-0.42, 0.42), phase: random(0, tau), sparks: count,
    })
  }

  function discharge(g: Rim, p: Paint, start: number, intensity: number, preset: SparksPreset) {
    if (preset === 'zap') {
      loop(g, p, start - 12, 24, 11, 0, Math.ceil(2 * intensity))
      return
    }
    const trace = preset === 'trace'
    const count = Math.min(16, Math.ceil(g.length / 76 + 1.4 * intensity))
    const step = g.length / count
    for (let i = 0; i < count; i++) {
      const s = start + (i + (i ? random(-0.15, 0.13) : 0)) * step
      const delay = i ? random(0.015, trace ? 0.07 : 0.14) : 0
      const limit = Math.min(35, g.h * 0.83)
      const height = trace ? random(6, 12) : i % 2 ? random(7, 16) : random(0.7, 1) * limit
      loop(g, p, s, step * (trace ? 1.04 : random(0.56, 1.06)), height, delay, Math.ceil(3 * intensity))
      shower(g, p, s, Math.ceil(2 * intensity), 173, delay)
    }
  }

  function sustain(f: Field, dt: number) {
    f.carry += dt * (4 + 18 * f.level ** 2) * (pace.light ? 0.65 : 1)
    f.time += dt * (85 + 160 * f.level)
    while (f.carry >= 1) {
      f.carry--
      const s = f.time + random(-15, 15) + (Math.random() < 0.5 ? f.rim.length / 2 : 0)
      loop(f.rim, f.paint, s, random(23, 45 + f.level * 30), 6 + random(11, 29) * f.level, 0, Math.ceil(f.level * 3))
      shower(f.rim, f.paint, s, 2, 72 + 132 * f.level, 0)
    }
  }

  // A travelling knot crosses two filaments as the loop stretches and pinches shut.
  function arc(a: Loop) {
    const t = a.age / a.life
    const lift = (1 - (1 - clamp(t * 3.2)) ** 3) * (1 - clamp((t - 0.42) / 0.58) ** 1.5)
    const power = (1 - t ** 1.65) * (0.87 + 0.13 * Math.sin(a.age * 89 + a.phase))
    const knot = Math.min(24, Math.round(24 * t * 1.35))
    const twist = t * 8 + a.phase
    for (let strand = 1; strand >= -1; strand -= 2) {
      ctx.beginPath()
      for (let i = 0; i <= 24; i++) {
        const u = i / 24
        const arch = Math.sin(Math.PI * u)
        const wave = Math.sin(u * tau * 1.5 - twist)
        const ripple = Math.sin(17 * u + twist) * 0.064 + Math.sin(i * 2.54 + Math.floor(t * 9)) * 0.037
        const bend = arch * (a.skew * lift + 0.07 * strand * wave) - Math.sin(tau * u) * 0.052 * lift
        const h = a.height * lift * arch * (0.91 + 0.15 * strand * wave + ripple)
        edge(a.rim, a.start + (u + bend) * a.span)
        const px = x + nx * h
        const py = y + ny * h
        ctx.lineTo(px, py)
        if (strand < 0) continue
        if (i === 0 || i === 24) light(a.paint, px, py, 18, power * 0.68)
        if (i % 5 === 2) light(a.paint, px, py, 13, power * 0.3)
        if (i === knot) {
          light(a.paint, px, py, 14, power)
          light(a.paint, px, py, 4, power)
        }
        if (i === 12 && t >= 0.28 && a.sparks) {
          const angle = Math.atan2(ny, nx)
          for (let j = 0; j < a.sparks; j++) {
            spark(a.paint, px, py, angle + random(-1.75, 1.75), random(50, 125), 0, 94)
          }
          a.sparks = 0
        }
      }
      if (strand === 1) plasma(a.paint, power, 1.13)
      else plasma(a.paint, power * 0.68, 0.73)
    }
  }

  function flash(f: Flash) {
    const fade = (1 - f.age / f.life) ** 1.6
    if (f.point) return light(f.paint, f.x, f.y, 18, fade)
    const strength = f.quiet ? 0.65 : 0.64 + 0.23 * Math.cos(76 * f.age)
    outline(f.rim, f.paint, fade * strength, f.shake ? shakeAt(f.age) : 0)
  }

  function draw<T extends Timed>(items: T[], dt: number, render: (item: T) => void, pool?: T[]) {
    let n = 0
    for (let i = 0; i < items.length; i++) {
      const item = items[i]!
      item.age += dt
      if (item.age >= item.life) {
        pool?.push(item)
        continue
      }
      items[n++] = item
      if (item.age >= 0) render(item)
    }
    items.length = n
  }

  function tick(now: number) {
    raf = 0
    if (!canvas.value) return stop()
    if (pace.skips(now - last)) return void (raf = requestAnimationFrame(tick))
    // Out of sight the sparks are gone at once, and what is held waits
    if (!seen) {
      flashes.length = arcs.length = sparks.length = 0
      if (!charge && !progress) stop()
      return pace.rest()
    }
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000))
    last = now
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, ctx.canvas.width / dpr, ctx.canvas.height / dpr)
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
    ctx.lineCap = ctx.lineJoin = 'round'
    draw(flashes, dt, flash)
    if (charge) {
      outline(charge.rim, charge.paint, 0.2 + charge.level * 0.64)
      if (!charge.reduced) sustain(charge, dt)
    }
    if (progress) meter(progress, dt)
    draw(arcs, dt, arc)
    draw(sparks, dt, mote, spare)
    if (arcs.length || sparks.length || flashes.length || (charge && !charge.reduced)
      || (progress && !progress.reduced && progress.level < 1)) raf = requestAnimationFrame(tick)
    else if (!charge && !progress) stop()
    else pace.rest()
  }

  function wake() {
    active.value = true
    if (canvas.value) {
      sight ??= watchOnScreen(canvas.value, (on) => {
        seen = on
        if (on) wake()
      })
    }
    pace.start()
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  function stop() {
    cancelAnimationFrame(raf)
    raf = 0
    pace.rest()
    sight?.()
    sight = undefined
    seen = true
    for (const f of flashes) f.shake?.cancel()
    flashes.length = arcs.length = sparks.length = spare.length = 0
    charge = progress = undefined
    if (canvas.value) canvas.value.width = canvas.value.height = 0
    active.value = false
  }

  function shakeAt(t: number) {
    return -6 * Math.exp(-t * 9) * Math.sin(t * 55)
  }

  function trigger(origin?: SparksOrigin, burst: SparksBurst = {}) {
    const el = burst.target ?? target()
    const intensity = Math.min(2, burst.intensity ?? toValue(options).intensity ?? 1)
    if (!el || !(intensity > 0)) return
    const field = prepare(el, burst.color)
    if (!field) return
    const { rim: g, paint, reduced } = field
    const preset = burst.preset ?? 'burst'
    const box = rectOf(ctx.canvas, zoom)
    const from = origin && pointOf(origin, zoom)
    const px = from ? from.x - box.left : g.x + g.w / 2
    const py = from ? from.y - box.top : g.y + g.h / 2
    const point = preset === 'tick'
    const quiet = reduced || preset === 'fizzle'
    if (preset !== 'zap' || reduced) {
      const life = point ? 0.26 : quiet ? 0.34 : 0.46
      const f: Flash = { rim: g, paint, x: px, y: py, point, quiet, age: 0, life }
      if (!quiet && preset === 'jolt') {
        const frames = Array.from({ length: 25 }, (_, i) => ({ transform: `translateX(${shakeAt(life * i / 24)}px)` }))
        f.shake = el.animate(frames, { duration: life * 1000, composite: 'add' })
      }
      if (flashes.length >= 12) flashes.shift()?.shake?.cancel()
      flashes.push(f)
    }
    if (!reduced) {
      if (point) {
        for (let i = 0; i < Math.round(8 * intensity); i++)
          spark(paint, px, py, random(-2.8, -0.34), random(85, 215), random(0, 0.02), 280)
      }
      else if (quiet) {
        for (let i = 0; i < Math.round(10 * intensity); i++)
          shower(g, paint, random(0, g.length), 1, 72, random(0, 0.09))
      }
      else {
        const start = origin ? nearest(g, px, py) : random(0, g.length)
        discharge(g, paint, start, intensity, preset)
      }
    }
    wake()
  }

  function setCharge(level: number, opts?: Pick<SparksBurst, 'target' | 'color'>) {
    const el = opts?.target ?? target()
    charge = level > 0 && el ? prepare(el, opts?.color, charge) : undefined
    if (charge) charge.level = clamp(level)
    if (charge || active.value) wake()
  }

  function setProgress(level: number, opts?: Pick<SparksBurst, 'target' | 'color'>) {
    const el = opts?.target ?? target()
    progress = level > 0 && el ? prepare(el, opts?.color, progress) : undefined
    if (progress) progress.level = clamp(level)
    if (progress || active.value) wake()
  }

  onBeforeUnmount(stop)
  return { trigger, setCharge, setProgress, stop, active }
}
