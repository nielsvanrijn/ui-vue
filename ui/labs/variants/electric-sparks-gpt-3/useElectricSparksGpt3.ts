import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

export interface SparksOptions { color?: string, intensity?: number }
export interface SparksOrigin { x: number, y: number }
export type SparksPreset = 'burst' | 'trace' | 'zap' | 'tick' | 'jolt' | 'fizzle'
export interface SparksBurst extends SparksOptions { preset?: SparksPreset, target?: HTMLElement }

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
  pixel.fillStyle = resolve(bg)
  pixel.fillRect(0, 0, 1, 1)
  const rgb = pixel.getImageData(0, 0, 1, 1).data
  const dark = bg ? rgb[0]! * 0.21 + rgb[1]! * 0.72 + rgb[2]! * 0.07 < 128 : matchMedia('(prefers-color-scheme: dark)').matches
  const base = resolve(css)
  const body = dark ? base : resolve(`color-mix(in oklab, ${base} 90%, black)`)
  const core = resolve(`color-mix(in oklab, ${base} ${dark ? '19%, white' : '74%, black'})`)
  const halo = resolve(`oklch(from ${base} l c calc(h + ${dark ? 26 : 12}))`)
  probe.remove()
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  glow.addColorStop(0, body)
  glow.addColorStop(0.18, `color-mix(in srgb, ${base} 62%, transparent)`)
  glow.addColorStop(0.48, `color-mix(in srgb, ${halo} 24%, transparent)`)
  glow.addColorStop(1, `color-mix(in srgb, ${halo} 0.1%, transparent)`)
  return { css, dark, body, core, glow }
}

export function useElectricSparksGpt3(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<SparksOptions> = {},
) {
  const active = ref(false)
  const sparks: Spark[] = []
  const spare: Spark[] = []
  const flashes: Flash[] = []
  let charge: Field | undefined
  let progress: Field | undefined
  let ctx: CanvasRenderingContext2D
  let dpr = 1
  let last = 0
  let raf = 0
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
    const box = el.getBoundingClientRect()
    const host = cv.getBoundingClientRect()
    if (!box.width || !box.height || !host.width || !host.height) return
    ctx = context
    dpr = Math.min(3, window.devicePixelRatio || 1)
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
    stroke(p.body, width * 10, alpha * (dark ? 0.075 : 0.055))
    stroke(p.body, width * 4.5, alpha * (dark ? 0.21 : 0.13))
    stroke(p.body, width * 2.2, alpha * (dark ? 0.58 : 0.45))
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

  interface Pulse extends Timed {
    rim: Rim
    start: number
    travel: number
    duration: number
    power: number
    carry: number
    impact: boolean
  }
  const arcs: Pulse[] = []

  function discharge(g: Rim, paint: Paint, start: number, intensity: number, preset: SparksPreset) {
    const small = preset === 'zap'
    const trace = preset === 'trace'
    const power = intensity * (small ? 0.29 : trace ? 0.55 : 1)
    const travel = small ? 17 : g.length / 2
    const duration = small ? 0.09 : trace ? 0.16 : 0.185 + Math.min(g.length / 4400, 0.15)
    if (arcs.length >= 10) arcs.shift()
    arcs.push({ rim: g, paint, age: 0, life: duration + 0.3, start, travel, duration, power, carry: 0, impact: false })
    shower(g, paint, start, Math.round(9 * power), 238, 0)
  }

  function flare(p: Paint, px: number, py: number, size: number, alpha: number) {
    light(p, px, py, size, alpha * 0.87)
    light(p, px, py, size * 1.65, alpha, 2.8)
    light(p, px, py, 1.8, alpha * 0.94, size * 0.76)
    ctx.globalAlpha = clamp(alpha)
    ctx.fillStyle = p.core
    ctx.beginPath()
    ctx.arc(px, py, size * 0.076, 0, tau)
    ctx.fill()
  }

  // Draw the smooth wake and two shorter, splitting currents from a single moving head.
  function comet(g: Rim, p: Paint, s: number, distance: number, direction: number, t: number, power: number) {
    const span = Math.min(115, g.length * 0.37, distance)
    const seed = Math.floor(t * 31) + direction * 38
    for (let part = 0; part < 4; part++) {
      const length = span * (1 - 0.21 * part)
      if (length < 4 * part) break
      ctx.beginPath()
      for (let i = 0; i <= 28; i++) {
        const u = i / 28
        edge(g, s - direction * u * length)
        const spread = part ? Math.sin(Math.PI * u) * (part * 3.5 + 2.8 * Math.sin(seed + i * 0.73) + 2.1 * Math.cos(seed * 1.8 + i * 2.65)) : 0
        ctx.lineTo(x + nx * spread, y + ny * spread)
      }
      if (!part) plasma(p, power * 0.75, 1.18)
      else plasma(p, power * (0.85 - part * 0.15), 1.2 - part * 0.19)
    }
    edge(g, s)
    flare(p, x, y, 20, power)
  }

  function sustain(f: Field, dt: number) {
    const { rim: g, paint: p, level } = f
    f.time += dt * (106 + level * 325)
    f.carry += dt * (10 + 64 * level ** 2)
    for (let dir = -1; dir <= 1; dir += 2) {
      const s = g.w / 2 - g.r + dir * f.time
      comet(g, p, s, 19 + 79 * level, dir, f.time / 240, 0.42 + level * 0.68)
    }
    while (f.carry >= 1) {
      f.carry--
      shower(g, p, g.w / 2 - g.r + (Math.random() < 0.5 ? f.time : -f.time), 1, 100 + 150 * level, 0)
    }
  }

  function arc(a: Pulse) {
    const { rim: g, paint: p, age, power, travel, duration, start } = a
    const t = clamp(age / duration)
    const distance = travel * (t + Math.sin(t * tau) * 0.04)
    const after = Math.max(0, age - duration)
    const fade = (1 - clamp(after / 0.3)) ** 1.65
    const gain = Math.min(1, power + 0.43)
    edge(g, start)
    if (age < 0.2) flare(p, x, y, 29, (1 - age / 0.2) ** 2 * gain)
    for (let dir = -1; dir <= 1; dir += 2) {
      const head = start + dir * distance
      const wake = Math.min(distance, 115) * (1 - clamp(after / 0.17))
      if (wake > 0) comet(g, p, head, wake, dir, Math.min(age, duration), fade * gain)
      if (after > 0) continue
      const emitted = Math.min(42, Math.floor(distance * power / 13))
      for (let i = a.carry; i < emitted; i++) {
        shower(g, p, start + dir * (i + 1) * 13 / power, 1, 205, 0)
      }
      if (dir > 0) a.carry = emitted
    }
    if (age < duration) return
    const end = start + travel
    if (!a.impact) {
      a.impact = true
      shower(g, p, end, Math.round(18 * power), 254, 0)
    }
    edge(g, end)
    flare(p, x, y, Math.min(46, 27 + power * 10) * (1 - after), fade * (1 + 0.22 * Math.cos(78 * after)))
    light(p, x, y, 44, fade * 0.57)
    if (after > 0.145 || power < 0.5) return
    const angle = Math.atan2(ny, nx)
    const reach = 33 * Math.min(1, after / 0.055) * (1 - after * 3)
    ctx.beginPath()
    for (let i = -1; i <= 1; i++) {
      const ray = angle + i * 0.87
      ctx.moveTo(x, y)
      for (let j = 1; j <= 7; j++) {
        const along = reach * (1 - Math.abs(i) * 0.27) * j / 7
        const side = Math.sin(j * 2.3 + i * 8 + Math.floor(after * 23)) * 2.4
        ctx.lineTo(x + Math.cos(ray) * along - Math.sin(ray) * side, y + Math.sin(ray) * along + Math.cos(ray) * side)
      }
    }
    plasma(p, 1 - after / 0.145, 1.06)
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
  }

  function wake() {
    active.value = true
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  function stop() {
    cancelAnimationFrame(raf)
    raf = 0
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
    const box = ctx.canvas.getBoundingClientRect()
    const px = origin ? origin.x - box.left : g.x + g.w / 2
    const py = origin ? origin.y - box.top : g.y + g.h / 2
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
