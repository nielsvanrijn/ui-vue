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

const NIGHT = ['#fffbe0', '#ffdd56', '#ff8424', '#ff3041', '#bb0d39']
const DAY = ['#fff6a2', '#ffd22b', '#ff8220', '#ff3636', '#d01945']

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

export function useFireEmbersGpt2(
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
    const count = Math.min(120, Math.ceil(power * (douse ? 6 : flare ? 10 : 9 + g.w / 20)))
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
    f.carry += dt * power * (fuse ? 68 : steady ? 3 + g.w * 0.055 : 16 + g.w * 0.09)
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
      const r = size * (1.3 - t * 0.68)
      const lean = Math.sin(p.phase + p.age * 9) * r * 1.6
      glow(ctx, paint, x, y, r * 3.5, r * 4, alpha * 0.41)
      ctx.globalAlpha = alpha
      ctx.fillStyle = paint.tones[t < 0.33 ? 2 : 3]!
      ctx.beginPath()
      ctx.moveTo(x + lean, y - 2.4 * r)
      ctx.quadraticCurveTo(x + 1.8 * r, y, x - lean * 0.33, y + r)
      ctx.quadraticCurveTo(x - 1.7 * r, y, x + lean, y - 2.4 * r)
      ctx.fill()
      ctx.fillStyle = core
      ctx.fillRect(x - r * 0.36, y - r * 0.46, r * 0.72, r)
    }
  }

  // Nested, asymmetric lobes follow the same bend with shorter inner tips.
  function tongue(ctx: Context, x: number, y: number, w: number, h: number, bend: number, tip: number) {
    ctx.beginPath()
    ctx.moveTo(x - w, y)
    ctx.bezierCurveTo(x - w * 0.62, y - h * 0.19, x + bend - w, y - h * 0.35, x + bend - w * 0.56, y - h * 0.56)
    ctx.bezierCurveTo(x + bend - w * 0.26, y - h * 0.71, x + tip - w * 0.22, y - h * 0.81, x + tip, y - h)
    ctx.bezierCurveTo(x + tip + w * 0.12, y - h * 0.81, x + bend + w * 0.75, y - h * 0.71, x + bend + w * 0.58, y - h * 0.56)
    ctx.bezierCurveTo(x + bend + w * 0.36, y - h * 0.35, x + w * 0.71, y - h * 0.19, x + w, y)
    ctx.closePath()
    ctx.fill()
  }

  function render(ctx: Context, f: Fire, dt: number) {
    scatter(f, dt)
    if (f.kind === 'douse') return
    const { g, paint, age, phase } = f
    const steady = f.kind === 'smoulder'
    const flare = f.kind === 'flare'
    const count = Math.min(90, Math.max(4, Math.ceil((g.w - g.radius) / (steady ? 10 : 13))))
    const step = (g.w - g.radius) / count
    const wind = Math.sin(age * 5 + phase) * 0.21 + 0.12
    ctx.globalCompositeOperation = 'source-over'
    for (let layer = -1; layer < 4; layer++) {
      if (layer >= 0) ctx.fillStyle = paint.tones[3 - layer]!
      for (let i = 0; i < count; i++) {
        const seed = i * 5.18 + Math.sin(i * 2.1) * 4 + phase
        const x = g.radius / 2 + step * (i + 0.5 + 0.23 * Math.sin(seed + age * 4))
        let k = heat(f, x)
        if (steady) k = Math.max(0, k - 0.16) * 1.09
        if (k < 0.025) continue
        const wave = 0.55 + 0.26 * Math.sin(seed + age * 10) + 0.22 * Math.sin(x * 0.107 - age * 7)
        const h = Math.min(g.oy * 0.82, (steady ? 42 : flare ? 59 : 44) * wave * k)
        const w = step * (0.48 + wave * 0.62) * clamp01(k * (steady ? 2 : 1.9))
        const base = g.ox + x
        const y = g.oy + 0.8
        if (layer === -1) {
          ctx.globalCompositeOperation = paint.dark ? 'lighter' : 'source-over'
          glow(ctx, paint, base, y - h * 0.35, w * 2.4, h * 0.78 + 5, k * 0.32)
          continue
        }
        ctx.globalCompositeOperation = 'source-over'
        const curl = Math.sin(seed + age * 9 - layer * 0.23)
        const bend = h * (wind * 0.36 + curl * 0.21)
        const tip = h * (wind + 0.31 * Math.sin(seed + age * 9 - 1.6))
        const scale = 1 - layer * 0.24
        ctx.globalAlpha = clamp01(k * (steady ? 2.1 : 2.7)) * (layer === 0 ? 0.93 : 1)
        tongue(ctx, base, y, w * (1 - 0.14 * layer), h * scale, bend * scale, tip * scale * scale)
      }
    }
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
