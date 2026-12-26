import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

export interface FireOptions {
  /** Any CSS colour to tint the flames with; leave empty for the fire palette */
  color?: string
  /** Scales the flames and embers, 0–2 */
  intensity?: number
}

export interface FireOrigin {
  x: number
  y: number
}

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

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
const rgba = (c: Rgb, a: number) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${clamp01(a)})`
const WHITE = { r: 255, g: 255, b: 255 }
const BLACK = { r: 0, g: 0, b: 0 }

/** Resolves any CSS colour (vars, oklch, …) to RGB by painting it */
function resolveColor(host: Element, css: string): Rgb | undefined {
  const probe = document.createElement('span')
  probe.style.color = css
  probe.style.display = 'none'
  host.appendChild(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  if (!computed) return undefined
  const pixel = document.createElement('canvas')
  pixel.width = pixel.height = 1
  const c = pixel.getContext('2d', { willReadFrequently: true })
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

const TAU = Math.PI * 2
const MAX_SPARKS = 220
type Context = CanvasRenderingContext2D

const NIGHT = ['#fffde4', '#ffdb69', '#ff8315', '#fc3505', '#a61008']
const DAY = ['#fff397', '#ffbc12', '#ff6a00', '#f32e09', '#ba160c']

function newField(f: Fire) {
  const sheet = document.createElement('canvas')
  const width = Math.min(440, Math.ceil(f.g.w) + 32)
  sheet.width = 256
  const height = sheet.height = 76
  const ctx = sheet.getContext('2d')!
  const image = ctx.createImageData(width, height)
  const gradient = ctx.createLinearGradient(0, 0, 256, 0)
  const tones = f.paint.tones
  gradient.addColorStop(0, tones[4]!)
  gradient.addColorStop(0.13, tones[4]!)
  gradient.addColorStop(0.26, tones[3]!)
  gradient.addColorStop(0.49, tones[2]!)
  gradient.addColorStop(0.72, tones[1]!)
  gradient.addColorStop(1, tones[0]!)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 256, 1)
  const colors = ctx.getImageData(0, 0, 256, 1).data
  sheet.width = width
  for (let i = 0; i < 256; i++) colors[i * 4 + 3] = 255 * clamp01((i - 7) / 85)
  return {
    sheet, ctx, image, colors: new Uint32Array(colors.buffer), pixels: new Uint32Array(image.data.buffer),
    prev: new Float32Array(width * height), next: new Float32Array(width * height),
    elapsed: 0, paint: f.paint,
  }
}

function palette(host: Element, color: string | undefined) {
  const dark = isDark(host)
  const tint = color && resolveColor(host, color)
  const tones = tint
    ? [mix(tint, WHITE, dark ? 0.94 : 0.65), mix(tint, WHITE, dark ? 0.55 : 0.28), tint, mix(tint, BLACK, dark ? 0.12 : 0.26), mix(tint, BLACK, 0.52)].map(c => rgba(c, 1))
    : dark ? NIGHT : DAY
  const halo = document.createElement('canvas')
  halo.width = halo.height = 64
  const ctx = halo.getContext('2d')!
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, tones[2]!)
  grad.addColorStop(0.35, tones[3]!)
  grad.addColorStop(1, tint ? rgba(tint, 0) : tones[3]! + '00')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)
  return { dark, tones, halo }
}

type Paint = ReturnType<typeof palette>
interface Fire {
  el: HTMLElement
  g: Geometry
  paint: Paint
  kind: FirePreset | 'smoulder'
  age: number
  life: number
  power: number
  origin: number
  start: number
  phase: number
  carry: number
  field?: ReturnType<typeof newField>
}

function glow(ctx: Context, paint: Paint, x: number, y: number, w: number, h: number, opacity: number) {
  ctx.globalAlpha = clamp01(opacity * (paint.dark ? 1 : 0.18))
  ctx.drawImage(paint.halo, x - w, y - h, 2 * w, 2 * h)
}

// Clockwise from the start of the straight top edge.
function edge(g: Geometry, s: number, out: FireOrigin) {
  const { w, h, radius: r } = g
  let d = ((s % g.perimeter) + g.perimeter) % g.perimeter
  let x = r
  let y = 0
  for (let i = 0; i < 4; i++) {
    const length = (i % 2 ? h : w) - 2 * r
    const l = Math.min(d, length)
    if (i % 2) y += i === 1 ? l : -l
    else x += i === 0 ? l : -l
    d -= l
    if (d <= 0) break
    const angle = (i - 1) * Math.PI / 2
    const arc = Math.min(d, Math.PI * r / 2)
    if (r) {
      x += r * (Math.cos(angle + arc / r) - Math.cos(angle))
      y += r * (Math.sin(angle + arc / r) - Math.sin(angle))
    }
    d -= arc
    if (d <= 0) break
  }
  out.x = g.ox + x
  out.y = g.oy + y
}

function envelope(t: number, duration: number) {
  return clamp01(t / 0.085) * clamp01((duration - t) / (duration * 0.69))
}

function heat(f: Fire, x: number) {
  const { g, kind, age, power } = f
  const dx = Math.abs(x - f.origin)
  if (kind === 'smoulder') return power
  if (kind === 'flare') return envelope(age, 0.46) * Math.exp(-dx * dx / 290) * 1.45 * power
  if (kind === 'ignite') {
    const d = Math.abs(((x - g.radius + g.perimeter) % g.perimeter) - f.start)
    return envelope(age - Math.min(d, g.perimeter - d) / g.perimeter * 0.52, 0.64) * power
  }
  if (kind === 'douse') return 0
  return envelope(age - dx / Math.max(850, g.w * 3), 0.78) * power
}

function measure(cv: HTMLCanvasElement, el: HTMLElement): Geometry {
  const host = cv.getBoundingClientRect()
  const rect = el.getBoundingClientRect()
  const w = rect.width
  const h = rect.height
  const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2)
  const perimeter = 2 * (w + h - 4 * radius) + TAU * radius
  const dpr = Math.min(window.devicePixelRatio || 1, 3)
  const width = Math.round(host.width * dpr)
  const height = Math.round(host.height * dpr)
  if (cv.width !== width || cv.height !== height) {
    cv.width = width
    cv.height = height
  }
  cv.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0)
  return { w, h, radius, perimeter, ox: rect.left - host.left, oy: rect.top - host.top }
}

export function useFireEmbersGpt1(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FireOptions> = {},
) {
  const active = ref(false)
  const fires: Fire[] = []
  const point = { x: 0, y: 0 }
  let smoulder: Fire | undefined
  let resize: ResizeObserver | undefined
  let theme: MutationObserver | undefined
  let motion: MediaQueryList | undefined
  let raf = 0
  let last = 0

    interface Spark {
    x: number
    y: number
    vx: number
    vy: number
    age: number
    life: number
    phase: number
    size: number
    smoke: boolean
    fall: boolean
    paint: Paint
  }
  const sparks: Spark[] = []
  const pool: Spark[] = []
  let smoke: HTMLCanvasElement | undefined

  function spark(f: Fire, x: number, y: number, vx: number, vy: number, delay = 0, mist = false) {
    if (sparks.length >= MAX_SPARKS) return
    const p = pool.pop() ?? { x, y, vx, vy, age: 0, life: 0, phase: 0, size: 0, smoke: false, fall: false, paint: f.paint }
    p.x = x
    p.y = y
    p.vx = vx
    p.vy = vy
    p.age = -delay
    p.life = mist ? rand(0.65, 1.1) : rand(0.49, 1.05)
    p.phase = rand(0, TAU)
    p.size = mist ? rand(5, 13) : rand(0.75, 1.75)
    p.smoke = mist
    p.fall = f.kind === 'douse'
    p.paint = f.paint
    sparks.push(p)
  }

  function burstSparks(f: Fire) {
    const { g, kind, power, origin } = f
    const douse = kind === 'douse'
    if (kind === 'ignite') return
    const flare = kind === 'flare'
    const count = Math.min(120, Math.ceil(power * (douse ? 6 : flare ? 17 : 12 + g.w / 14)))
    for (let i = 0; i < count; i++) {
      const x = flare ? origin + rand(-5, 5) : rand(g.radius * 0.6, g.w - g.radius * 0.6)
      const delay = rand(0, 0.085) + (kind === 'blaze' ? Math.abs(x - origin) / Math.max(g.w * 3, 850) : 0)
      const v = douse ? rand(34, 86) : rand(110, 270) * (0.8 + power * 0.2)
      const angle = rand(-1, 1) * (flare ? 1.14 : 0.64)
      spark(f, g.ox + x, g.oy, Math.sin(angle) * v, -Math.cos(angle) * v, delay)
    }
    if (douse) {
      const n = Math.min(32, Math.ceil(g.w / 12))
      for (let i = 0; i < n; i++) {
        const x = g.ox + (i + rand(0.1, 0.9)) * g.w / n
        spark(f, x, g.oy, rand(-12, 12), rand(-67, -26), rand(0, 0.18), true)
      }
    }
  }

  function scatter(f: Fire, dt: number) {
    const { g, kind, age, power } = f
    if (kind === 'douse') return
    const steady = kind === 'smoulder'
    const fuse = kind === 'ignite' && age < 0.26
    f.carry += dt * power * (fuse ? 68 : steady ? 3 + g.w * 0.055 : 25 + g.w * 0.13)
    while (f.carry >= 1) {
      f.carry--
      if (fuse) {
        const s = f.start + (Math.random() < 0.5 ? -1 : 1) * age / 0.52 * g.perimeter
        edge(g, s, point)
        const side = (point.x - g.ox) / g.w - 0.5
        spark(f, point.x, point.y, side * rand(95, 220), point.y > g.oy + g.h * 0.8 ? rand(0, 64) : -rand(75, 175))
        continue
      }
      const x = kind === 'flare' ? f.origin + rand(-8, 8) : rand(g.radius * 0.5, g.w - g.radius * 0.5)
      const k = heat(f, x)
      if (k < 0.06 || (!steady && Math.random() > k)) continue
      spark(f, g.ox + x, g.oy - 2, rand(-42, 42), -rand(50, 124) * (0.55 + k * 0.6))
    }
  }

  function drawSparks(ctx: Context, dt: number) {
    const drag = Math.exp(-3.2 * dt)
    const width = ctx.canvas.width / Math.min(window.devicePixelRatio || 1, 3)
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i]!
      p.age += dt
      if (p.age >= p.life || p.y < 0 || p.x < 0 || p.x > width) {
        sparks[i] = sparks[sparks.length - 1]!
        sparks.pop()
        pool.push(p)
        continue
      }
      if (p.age < 0) continue
      const t = p.age / p.life
      const wind = Math.sin(p.age * 8 + p.phase) * 26 + Math.sin(p.y * 0.11 + p.age * 5) * 15
      p.vx += ((p.smoke ? wind * 0.78 : wind) - p.vx) * (1 - drag)
      p.vy += ((p.smoke ? -38 : p.fall ? 55 : -31) - p.vy) * (1 - drag)
      p.x += p.vx * dt
      p.y += p.vy * dt
      const { x, y, paint, size } = p
      const a = clamp01(Math.min(y, x, width - x) / 14) * (1 - t * t)
      if (p.smoke) {
        if (!smoke) {
          smoke = document.createElement('canvas')
          smoke.width = smoke.height = 64
          const c = smoke.getContext('2d')!
          const grad = c.createRadialGradient(32, 32, 0, 32, 32, 32)
          grad.addColorStop(0, '#827b7a')
          grad.addColorStop(1, '#827b7a00')
          c.fillStyle = grad
          c.fillRect(0, 0, 64, 64)
        }
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = a * clamp01(t * 6) * (paint.dark ? 0.42 : 0.22)
        const r = size * (1 + t * 1.7)
        ctx.drawImage(smoke, x - r, y - 1.2 * r, 2 * r, 2.4 * r)
        continue
      }
      ctx.globalCompositeOperation = paint.dark ? 'lighter' : 'source-over'
      const flicker = 0.78 + 0.22 * Math.sin(p.phase + p.age * 27)
      const alpha = a * flicker
      const core = paint.tones[paint.dark ? Math.min(3, Math.floor(t * 4)) : t < 0.4 ? 2 : 3]!
      glow(ctx, paint, x, y, size * 4.6, size * 5.2, alpha * 0.57)
      ctx.globalAlpha = alpha
      ctx.strokeStyle = core
      ctx.lineWidth = size * (1 - t * 0.48)
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x - p.vx * 0.019, y - p.vy * 0.019)
      ctx.stroke()
    }
  }

  function render(ctx: Context, f: Fire, dt: number) {
    scatter(f, dt)
    if (f.kind === 'douse') return
    const { g, paint, age, phase } = f
    const steady = f.kind === 'smoulder'
    if (steady && f.power < 0.26) return
    const span = g.w + 32
    if (!f.field || f.field.paint !== paint || f.field.sheet.width !== Math.min(440, Math.ceil(span))) f.field = newField(f)
    const field = f.field
    const { width, height } = field.sheet
    const dx = span / width
    const speed = steady ? 1.26 : f.kind === 'flare' ? 2.85 : 2.12
    field.elapsed += dt
    // Advect heat in fixed steps, following the draft back to its source.
    while (field.elapsed >= 1 / 60) {
      field.elapsed -= 1 / 60
      const time = age - field.elapsed
      const { prev, next } = field
      for (let i = 1; i < width - 1; i++) {
        const x = i * dx - 16
        const wave = 0.49 + 0.31 * Math.sin(x * 0.16 + time * 8 + phase)
          + 0.23 * Math.sin(x * 0.43 - time * 16) + 0.17 * Math.cos(x * 0.076 - time * 6) + 0.1 * Math.sin(x * 0.79 + time * 23)
        const edge = clamp01((Math.min(x, g.w - x) - g.radius * 0.42) / 5)
        const fuel = heat(f, x) * edge * (0.23 + wave * 1.07)
        next[i] = Math.min(1.16, fuel * (steady ? 1.18 : 0.93))
      }
      for (let j = 1; j < height; j++) {
        const row = j * width
        const drift = Math.sin(time * 10 - j * 0.24)
        const wind = 0.56 * Math.sin(j * 0.15 - time * 7) + 0.53 * Math.sin(j * 0.29 - time * 11 + phase)
        const shift = time * 4.7 - j * 0.077
        for (let i = 1; i < width - 1; i++) {
          const swirl = Math.sin(i * 0.19 + shift) * Math.sin(i * 0.064 - shift + phase)
          const u = Math.max(0, Math.min(width - 1.001, i - (wind + swirl * 1.3) / dx))
          const lift = Math.max(0.32, speed + 0.74 * swirl + 0.39 * Math.sin(i * 0.37 + shift * 3) + 0.18 * drift)
          const v = Math.max(0, j - lift)
          const k = Math.floor(v) * width + Math.floor(u)
          const a = prev[k]! + (prev[k + 1]! - prev[k]!) * (u % 1)
          const b = prev[k + width]! + (prev[k + width + 1]! - prev[k + width]!) * (u % 1)
          const value = a + (b - a) * (v % 1)
          next[row + i] = Math.max(0, value * 0.987 - 0.037 - 0.015 * swirl)
        }
      }
      field.prev = next
      field.next = prev
    }
    const { pixels, colors, prev } = field
    for (let j = 0; j < height; j++) {
      const row = (height - 1 - j) * width
      const cool = clamp01((height - j) / 17)
      for (let i = 0; i < width; i++) {
        const energy = prev[j * width + i]! * cool * clamp01(Math.min(i, width - i) / 9)
        pixels[row + i] = colors[Math.min(255, Math.floor(energy * 255))]!
      }
    }
    field.ctx.putImageData(field.image, 0, 0)
    for (let x = 7; x < g.w; x += 14) {
      const a = heat(f, x)
      glow(ctx, paint, g.ox + x, g.oy - 2, 28, 12 + 15 * a, a * 0.21)
    }
    ctx.globalAlpha = steady ? clamp01(f.power * 1.4) : 1
    ctx.drawImage(field.sheet, g.ox - 16, g.oy - height + 1, span, height)
  }

  function outline(ctx: Context, f: Fire, calm: boolean) {
    const { g, paint, kind, age, life, power } = f
    const steady = kind === 'smoulder'
    const fuse = !calm && kind === 'ignite'
    const t = age / life
    const a = steady ? power * 0.52 : envelope(age, life) * Math.min(1, power) * (fuse || calm ? 1 : 0.65)
    const reach = clamp01(age / 0.26) * g.perimeter / 2
    ctx.beginPath()
    if (fuse && age < 0.26) {
      const steps = Math.max(1, Math.min(300, Math.ceil(reach * 0.8)))
      for (let i = 0; i <= steps; i++) {
        edge(g, f.start - reach + i * 2 * reach / steps, point)
        ctx.lineTo(point.x, point.y)
        if (i === 0 || i === steps) {
          glow(ctx, paint, point.x, point.y, 13, 13, 0.86)
          ctx.globalAlpha = 1
          ctx.fillStyle = paint.tones[paint.dark ? 0 : 2]!
          ctx.fillRect(point.x - 1.25, point.y - 1.25, 2.5, 2.5)
        }
      }
    }
    else ctx.roundRect(g.ox, g.oy, g.w, g.h, g.radius)
    ctx.strokeStyle = paint.tones[3]!
    ctx.globalAlpha = clamp01(a * 0.09)
    ctx.lineWidth = 9
    ctx.stroke()
    ctx.globalAlpha = a * 0.2
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.strokeStyle = paint.tones[kind === 'douse' || t > 0.65 ? 3 : paint.dark && !steady ? 1 : 2]!
    ctx.globalAlpha = clamp01(a * (steady ? 1.45 : 1))
    ctx.lineWidth = 1.3
    ctx.stroke()
  }

  function tick(now: number) {
    raf = 0
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    const dt = Math.max(0.001, Math.min(0.05, (now - last) / 1000))
    last = now
    const calm = !!motion?.matches
    ctx.clearRect(0, 0, cv.width, cv.height)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (let i = smoulder ? -1 : 0; i < fires.length; i++) {
      const f = i < 0 ? smoulder! : fires[i]!
      f.age += dt
      if (f.age >= f.life) {
        fires.splice(i--, 1)
        continue
      }
      ctx.globalCompositeOperation = f.paint.dark ? 'lighter' : 'source-over'
      outline(ctx, f, calm)
      if (!calm) render(ctx, f, dt)
    }
    if (calm) sparks.length = pool.length = 0
    else drawSparks(ctx, dt)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    if (fires.length || sparks.length || (smoulder && !calm)) raf = requestAnimationFrame(tick)
    else if (!smoulder) stop()
  }

  function resizeSmoulder() {
    if (!smoulder || !canvas.value) return
    smoulder.g = measure(canvas.value, smoulder.el)
    run()
  }

  function refresh() {
    if (!smoulder || !canvas.value) return
    smoulder.paint = palette(canvas.value.parentElement ?? smoulder.el, toValue(options).color)
    resizeSmoulder()
  }

  function run() {
    if (!motion) {
      motion = matchMedia('(prefers-reduced-motion: reduce)')
      motion.addEventListener('change', refresh)
    }
    active.value = true
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    motion?.removeEventListener('change', refresh)
    motion = undefined
    resize?.disconnect()
    theme?.disconnect()
    smoulder = undefined
    pool.length = sparks.length = fires.length = 0
    smoke = undefined
    active.value = false
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  function source(cv: HTMLCanvasElement, el: HTMLElement, kind: Fire['kind'], power: number, color?: string, origin?: FireOrigin): Fire {
    const g = measure(cv, el)
    const rect = el.getBoundingClientRect()
    const x = origin ? origin.x - rect.left : g.w / 2
    let start = g.w / 2 - g.radius
    if (origin && kind === 'ignite') {
      let best = Infinity
      for (let i = 0; i < 128; i++) {
        const s = i * g.perimeter / 128
        edge(g, s, point)
        const d = (point.x - g.ox - x) ** 2 + (point.y - g.oy - origin.y + rect.top) ** 2
        if (d < best) {
          best = d
          start = s
        }
      }
    }
    return {
      el, g, kind, power, start, age: 0, phase: rand(0, TAU), carry: 0,
      origin: Math.max(g.radius, Math.min(g.w - g.radius, x)),
      paint: palette(cv.parentElement ?? el, color),
      life: kind === 'smoulder' ? Infinity : kind === 'flare' ? 0.78 : kind === 'douse' ? 0.6 : 1.32,
    }
  }

  function trigger(origin?: FireOrigin, burst: FireBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    const opts = toValue(options)
    const power = Math.max(0, Math.min(2, burst.intensity ?? opts.intensity ?? 1))
    if (!power) return
    const kind = burst.preset ?? 'blaze'
    const f = source(cv, el, kind, power, burst.color ?? opts.color, origin)
    if (kind === 'douse') {
      for (let i = fires.length - 1; i >= 0; i--) {
        if (fires[i]!.el === el) fires.splice(i, 1)
      }
    }
    if (fires.length >= 4) fires.shift()
    fires.push(f)
    run()
    if (motion?.matches) f.life = kind === 'flare' ? 0.36 : 0.55
    else burstSparks(f)
  }

  function setSmoulder(level: number) {
    resize?.disconnect()
    theme?.disconnect()
    const cv = canvas.value
    const el = target()
    const power = clamp01(level) * Math.max(0, Math.min(2, toValue(options).intensity ?? 1))
    if (!cv || !el || !power) {
      smoulder = undefined
      if (active.value && !raf) stop()
      return
    }
    if (smoulder?.el === el) {
      smoulder.power = power
      refresh()
    }
    else smoulder = source(cv, el, 'smoulder', power, toValue(options).color)
    resize ??= new ResizeObserver(resizeSmoulder)
    resize.observe(el)
    resize.observe(cv)
    theme ??= new MutationObserver(refresh)
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] })
    run()
  }

  onBeforeUnmount(stop)
  return { trigger, setSmoulder, stop, active }
}
