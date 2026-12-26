import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

export interface WaterSplashGpt3Options {
  /** Any CSS colour, `var(--ui-info)` included */
  color?: string
  /** Scales the number of drops, 0–2 */
  intensity?: number
}

export interface WaterSplashGpt3Origin {
  x: number
  y: number
}

/**
 * - `splash`: a crown of drops thrown up from the origin that fall and ripple on the element's bottom edge
 * - `drip`: drops bead on the outline, run down the sides and drip off the bottom
 * - `ripple`: calm concentric rings from the origin
 * - `rain`: a short shower onto the element's top edge, splatting, with a few drops running down
 */
export type WaterSplashGpt3Preset = 'splash' | 'drip' | 'ripple' | 'rain'

export interface WaterSplashGpt3Burst {
  preset?: WaterSplashGpt3Preset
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
  /** Offset of the element inside the canvas, in CSS px */
  ox: number
  oy: number
}

const WHITE: Rgb = { r: 255, g: 255, b: 255 }
const BLACK: Rgb = { r: 0, g: 0, b: 0 }

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
const rgba = (c: Rgb, a: number) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${Math.max(0, Math.min(1, a))})`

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

type Context = CanvasRenderingContext2D
interface Paint {
  core: string
  tint: string
  light: HTMLCanvasElement
  haze: HTMLCanvasElement
}
interface Layer {
  age: number
  life: number
  render: (ctx: Context, age: number, t: number) => void
}

const MAX_LAYERS = 400
const GRAVITY = 960
const TAU = Math.PI * 2
const clamp = (x: number) => Math.min(1, Math.max(0, x))

// Bake the falloff once, including the narrow hot centre.
function sprite(core: Rgb, band: Rgb, tint: Rgb, haze: boolean, dark: boolean) {
  const img = document.createElement('canvas')
  img.width = img.height = 96
  const ctx = img.getContext('2d')!
  const grad = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
  if (haze) {
    grad.addColorStop(0, rgba(tint, 0.9))
    grad.addColorStop(0.42, rgba(tint, 0.32))
  }
  else {
    grad.addColorStop(0, rgba(core, 1))
    grad.addColorStop(0.105, rgba(core, 1))
    grad.addColorStop(0.205, rgba(band, 0.93))
    grad.addColorStop(0.36, rgba(tint, dark ? 0.5 : 0.2))
    grad.addColorStop(0.64, rgba(tint, dark ? 0.13 : 0.035))
  }
  grad.addColorStop(1, rgba(tint, 0))
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 96, 96)
  return img
}

function palette(c: Rgb, dark: boolean): Paint {
  const core = dark ? mix(c, WHITE, 0.92) : mix(c, BLACK, 0.23)
  const band = dark ? mix(c, WHITE, 0.48) : c
  return {
    core: rgba(core, 1), tint: rgba(c, 1),
    light: sprite(core, band, c, false, dark),
    haze: sprite(core, band, c, true, dark),
  }
}

function spot(ctx: Context, img: HTMLCanvasElement, x: number, y: number, rx: number, ry: number, alpha: number) {
  if (alpha < 0.005) return
  ctx.globalAlpha = Math.min(1, alpha)
  ctx.drawImage(img, x - rx, y - ry, rx * 2, ry * 2)
}

function stroke(ctx: Context, paint: Paint, width: number, alpha: number) {
  ctx.strokeStyle = paint.tint
  ctx.globalAlpha = alpha * 0.12
  ctx.lineWidth = width * 5
  ctx.stroke()
  ctx.globalAlpha = alpha * 0.48
  ctx.lineWidth = width * 2.2
  ctx.stroke()
  ctx.strokeStyle = paint.core
  ctx.globalAlpha = alpha
  ctx.lineWidth = width
  ctx.stroke()
}

export function useWaterSplashGpt3(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<WaterSplashGpt3Options> = {},
) {
  const active = ref(false)
  const layers: Layer[] = []
  let dark = true
  let dpr = 1
  let cw = 0
  let ch = 0
  let raf = 0
  let last = 0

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
    return { w, h, radius, ox: rect.left - host.left, oy: rect.top - host.top }
  }

  // Schedule the whole burst, including impacts, before the first frame.
  function add(delay: number, life: number, render: Layer['render']) {
    if (layers.length < MAX_LAYERS) layers.push({ age: -delay, life, render })
  }

  function sheen(g: Geometry, paint: Paint) {
    add(0, 0.48, (ctx, _, t) => {
      ctx.beginPath()
      ctx.roundRect(g.ox, g.oy, g.w, g.h, g.radius)
      stroke(ctx, paint, 1.4, Math.sin(Math.PI * Math.sqrt(t)) * 0.75)
    })
  }

  function wave(x: number, y: number, paint: Paint, delay: number, radius: number, flat: number, life: number, strength: number) {
    const reach = Math.min(radius, x - 3, cw - x - 3, (Math.min(y, ch - y) - 3) / flat)
    if (reach < 2) return
    add(delay, life, (ctx, _, t) => {
      const r = reach * (1 - (1 - t) ** 2)
      const a = strength * (1 - t) ** 1.45
      spot(ctx, paint.haze, x, y, r + 10, flat * r + 4, a * 0.23)
      ctx.beginPath()
      ctx.ellipse(x, y, r, r * flat, 0, 0, TAU)
      stroke(ctx, paint, 1.1 - t * 0.5, a * 0.62)
      if (flat === 1) {
        for (let i = 0; i < 12; i++) {
          const theta = i * TAU / 12 + t * 0.24
          const glow = 5 + 2 * Math.cos(i * 3 + t * TAU)
          spot(ctx, paint.light, x + Math.cos(theta) * r, y + Math.sin(theta) * r, glow, glow, a * 0.8)
        }
      }
      const u = -0.75 + t * 2.4
      for (let i = 0; i < 2; i++) {
        const angle = u + i * Math.PI
        ctx.beginPath()
        ctx.ellipse(x, y, r, r * flat, 0, angle, angle + 0.92)
        stroke(ctx, paint, 1.25, a * 0.65)
      }
    })
  }

  function light(ctx: Context, paint: Paint, x: number, y: number, vx: number, vy: number, size: number, alpha: number, tail: number) {
    const speed = Math.hypot(vx, vy)
    const length = speed * tail
    const radius = size * 4.6
    const a = alpha * clamp(Math.min(x, y, cw - x, ch - y) / 12)
    if (a < 0.005) return
    if (length > 0.5) {
      const c = dpr * vx / speed
      const s = dpr * vy / speed
      ctx.setTransform(c, s, -s, c, x * dpr, y * dpr)
      spot(ctx, paint.haze, -length * 0.55, 0, length * 0.86, radius * 0.58, a * 0.75)
      spot(ctx, paint.light, -length * 0.29, 0, length * 1.08, radius * 0.57, a * 0.77)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    spot(ctx, paint.light, x, y, radius, radius, a)
  }

  function fly(paint: Paint, x: number, y: number, vx: number, vy: number, size: number, delay: number, life: number, tail: number, land = false) {
    add(delay, life, (ctx, age, t) => {
      const alpha = (land ? 1 : clamp((1 - t) * 4)) * (vy > 0 ? 1 : 0.26 + 0.74 * clamp(age / 0.105))
      light(ctx, paint, x + vx * age, y + age * (vy + GRAVITY * age / 2),
        vx, vy + GRAVITY * age, size, alpha, Math.min(tail, age))
    })
  }

  function impact(paint: Paint, x: number, y: number, delay: number, size: number) {
    wave(x, y, paint, delay, 5 + size * 4, 0.26, 0.36, 0.8)
    add(delay, 0.18, (ctx, _, t) => {
      spot(ctx, paint.light, x, y, 16 + 12 * t, 5 - 2 * t, (1 - t) ** 2)
    })
    for (let i = 0; i < 2; i++) {
      const up = rand(66, 135)
      fly(paint, x, y, (i ? 1 : -1) * rand(28, 88), -up, rand(0.55, 1), delay, up * 2 / GRAVITY, 0.016)
    }
  }

  function spray(paint: Paint, x: number, y: number, count: number, delay: number) {
    for (let i = 0; i < count; i++) {
      const vx = rand(-230, 230)
      const vy = -rand(70, 260)
      const size = rand(0.48, 1.08)
      add(delay + rand(0, 0.07), rand(0.32, 0.72), (ctx, age, t) => {
        const travel = (1 - Math.exp(-3.2 * age)) / 3.2
        const px = x + vx * travel
        const py = y + vy * travel + age * age * 120
        const a = (1 - t * t) * clamp(age / 0.13)
        spot(ctx, paint.haze, px, py, 12, 10, a * 0.066)
        light(ctx, paint, px, py, vx, vy, size, a, 0.016 * (1 - t) ** 3)
      })
    }
  }

  // Follow the rounded side down to the underside, then stretch and release.
  function runner(g: Geometry, paint: Paint, start: number, y: number, delay: number, size: number) {
    const side = start < g.w / 2 ? -1 : 1
    const r = g.radius
    const edge = side === -1 ? r : g.w - r
    const x = side === -1 ? Math.max(r, start) : Math.min(edge, start)
    const top = Math.abs(x - edge)
    const turn = r * Math.PI / 2
    const straight = g.h - 2 * r
    const from = y <= r ? -top : turn + Math.min(straight, y - r)
    const end = 2 * turn + straight
    const bottom = y > g.h / 2 && g.h - y < Math.min(start, g.w - start)
    const run = bottom ? 0 : Math.sqrt((end - from) / 420)
    const hang = rand(0.16, 0.33)
    const finalX = g.ox + (bottom ? x : edge)
    add(delay, run + hang, (ctx, age) => {
      const stretch = clamp((age - run) / hang) ** 3
      const head = Math.min(end, from + 420 * age ** 2)
      const length = Math.min(42, head - from)
      const trail = bottom ? 0 : length * (1 - clamp((age - run) / hang))
      ctx.beginPath()
      for (let i = 12; i >= 0; i--) {
        const s = head - trail * i / 12
        let px = finalX
        let py = g.oy + g.h + 5 * stretch * (1 - i / 12)
        if (!bottom && s < end) {
          const a = r ? (Math.min(turn, Math.max(0, s)) + Math.max(0, s - turn - straight)) / r : 0
          px = g.ox + edge + side * (Math.min(0, s) + r * Math.sin(a))
          py = g.oy + r * (1 - Math.cos(a)) + Math.max(0, Math.min(straight, s - turn))
        }
        if (i === 12) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
        if (!i) {
          if (trail > 1 || stretch > 0.1) stroke(ctx, paint, size * 0.6, 0.42)
          const radius = size * (5 + stretch)
          spot(ctx, paint.light, px, py, radius, radius, clamp(age / 0.1))
        }
      }
    })
    fly(paint, finalX, g.oy + g.h + 5, 0, 54, size * 1.25, delay + run + hang, 0.37, 0.044)
    fly(paint, finalX, g.oy + g.h + 2, 0, 30, size * 0.58, delay + run + hang + 0.052, 0.36, 0.026)
  }

  function rain(g: Geometry, paint: Paint, intensity: number) {
    const count = Math.max(1, Math.round(32 * intensity))
    for (let i = 0; i < count; i++) {
      const x = rand(1, Math.max(1, g.w - 1))
      const dx = Math.max(0, g.radius - Math.min(x, g.w - x))
      const top = g.oy + g.radius - Math.sqrt(Math.max(0, g.radius ** 2 - dx ** 2))
      const travel = Math.max(1, Math.min(top, 54))
      const fall = travel / rand(365, 475)
      const delay = (i + Math.random()) / count * 0.82
      const vx = rand(-64, -24)
      const size = rand(1.05, 1.85)
      add(delay, fall, (ctx, age) => {
        light(ctx, paint, g.ox + x - vx * (fall - age), top - travel * (1 - age / fall),
          vx, travel / fall, size, clamp(age / 0.052), Math.min(0.039, age * 0.65))
      })
      impact(paint, g.ox + x, top, delay + fall, size)
      if (i % 6 === 0) {
        const up = rand(125, 190)
        const air = up * 2 / GRAVITY
        fly(paint, g.ox + x, top, 0, -up, 1.85, delay + fall, air, 0.035, true)
        wave(g.ox + x, top, paint, delay + fall + air, 18, 0.22, 0.42, 0.9)
      }
      if (i % 8 === 1) runner(g, paint, x, 0, delay + fall, size)
    }
  }

  // A rippled lip seen in perspective, lit most strongly at the tips.
  function crown(paint: Paint, x: number, y: number, intensity: number) {
    const count = 13
    const phase = rand(0, TAU)
    const angles = Array.from({ length: count }, (_, i) => (i + rand(-0.25, 0.25)) * TAU / count + phase)
    const heights = Array.from({ length: count }, () => rand(0.48, 1.22))
    const radius = Math.max(8, Math.min(x - 9, cw - x - 9, 47))
    const height = Math.max(5, Math.min(33, y * 0.45))
    add(0, 0.42, (ctx, _, t) => {
      const lift = 4 * t * (1 - t)
      const r = radius * (1 - (1 - t) ** 2)
      const h = height * lift
      const fade = clamp((1 - t) * 2.4)
      spot(ctx, paint.haze, x, y - h * 0.34, r * 1.3, h + 8, fade * 0.32)
      for (let i = 0; i < count; i++) {
        const a = angles[i]!
        const b = i === count - 1 ? angles[0]! + TAU : angles[i + 1]!
        const sin = Math.sin(a)
        const px = x + Math.cos(a) * r
        const py = y + sin * r * 0.26 - h * heights[i]!
        const qx = x + Math.cos(b) * r
        const qy = y + Math.sin(b) * r * 0.26 - h * heights[(i + 1) % count]!
        const f = fade * (0.74 + sin * 0.2)
        const cx = x + Math.cos((a + b) / 2) * r * 0.82
        const cy = (py + qy) / 2 + h * (0.16 + 0.25 * sin ** 2)
        ctx.beginPath()
        ctx.moveTo(px, py)
        ctx.quadraticCurveTo(cx, cy, qx, qy)
        stroke(ctx, paint, 1.1, f * lift * 0.74)
        ctx.lineTo(x + (qx - x) * 0.57, y + Math.sin(b) * r * 0.14)
        ctx.lineTo(x + (px - x) * 0.57, y + sin * r * 0.14)
        ctx.closePath()
        ctx.fillStyle = paint.tint
        ctx.globalAlpha = f * lift * 0.33
        ctx.fill()
        light(ctx, paint, px, py, Math.cos(a) * 92, (2 * t - 1) * 160, 1.62, f * lift, 0.058)
      }
    })
    for (let i = 0; i < count; i++) {
      const a = angles[i]!
      const px = x + Math.cos(a) * radius * 0.64
      const py = y + Math.sin(a) * radius * 0.165 - height * heights[i]! * 0.96
      for (let k = 0; k < Math.round(2 * intensity); k++) {
        const up = Math.min(Math.sqrt(2 * GRAVITY * Math.max(0, py - 7)), rand(92, 228))
        const vx = Math.cos(a) * rand(64, 158)
        fly(paint, px, py, vx, -up, rand(0.8, 1.9), 0.168 + k * 0.014, 0.52, 0.032)
      }
    }
  }

  function splash(g: Geometry, x: number, y: number, paint: Paint, intensity: number) {
    wave(x, y, paint, 0.02, 63, 0.28, 0.74, 0.93)
    crown(paint, x, y, intensity)
    spray(paint, x, y, Math.round(26 * intensity), 0.038)
    const height = Math.max(5, Math.min(y - 10, 64))
    const lean = rand(-8, 8)
    // The rebounding centre narrows and pinches off a single bright pearl.
    add(0.22, 0.42, (ctx, _, t) => {
      const lift = 4 * t * (1 - t)
      for (let i = 0; i <= 20; i++) {
        const u = i / 20
        const px = x + lean * u * lift
        const py = y - height * 0.72 * lift * u
        const neck = 2.5 + 12 * (1 - u) ** 5 + 3 * u ** 7
        spot(ctx, paint.light, px, py, neck * 2, 8, 0.44 * lift)
      }
    })
    const px = x + lean
    const py = y - height * 0.72
    const up = Math.sqrt(2 * GRAVITY * height * 0.28)
    const flight = (up + Math.sqrt(up * up + 2 * GRAVITY * Math.max(0, g.oy + g.h - py))) / GRAVITY
    const vx = lean * 1.8
    fly(paint, px, py, vx, -up, 3.15, 0.43, flight, 0.038, true)
    fly(paint, px, py, vx, -up * 0.84, 1.3, 0.46, flight * 0.92, 0.028)
    impact(paint, px + vx * flight, g.oy + g.h, 0.43 + flight, 3.2)
    wave(x, y, paint, 0.52, 46, 0.23, 0.55, 0.75)
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    layers.length = 0
    active.value = false
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  function tick(now: number) {
    const ctx = canvas.value?.getContext('2d')
    if (!ctx) return stop()
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
    last = now
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, cw, ch)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
    let live = 0
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i]!
      layer.age += dt
      if (layer.age >= layer.life) continue
      if (layer.age >= 0) layer.render(ctx, layer.age, layer.age / layer.life)
      layers[live++] = layer
    }
    layers.length = live
    if (live) raf = requestAnimationFrame(tick)
    else stop()
  }

  function trigger(origin?: WaterSplashGpt3Origin, burst: WaterSplashGpt3Burst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    const opts = toValue(options)
    const intensity = Math.min(2, Math.max(0, burst.intensity ?? opts.intensity ?? 1))
    if (!intensity || layers.length >= MAX_LAYERS) return
    const host = cv.parentElement ?? el
    dark = isDark(host)
    const paint = palette(resolveColor(host, burst.color ?? opts.color ?? 'var(--ui-info)') ?? { r: 56, g: 152, b: 236 }, dark)
    const rect = sizeCanvas(cv)
    const g = measure(el, rect)
    const x = origin ? origin.x - rect.left : g.ox + g.w / 2
    const y = origin ? origin.y - rect.top : g.oy + g.h / 2

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      layers.length = 0
      sheen(g, paint)
    }
    else if (burst.preset === 'rain') rain(g, paint, intensity)
    else if (burst.preset === 'drip') {
      sheen(g, paint)
      const n = Math.max(2, Math.round(7 * intensity))
      for (let i = 0; i < n; i++) {
        const start = origin ? Math.min(g.w, Math.max(0, x - g.ox + rand(-0.4, 0.4) * g.w)) : rand(0, g.w)
        const localY = origin ? y - g.oy : rand(0, g.h)
        const height = localY <= Math.min(start, g.w - start, g.h / 2) ? 0 : localY
        runner(g, paint, start, height, rand(0, 0.26), rand(1.4, 2.5))
      }
    }
    else if (burst.preset === 'ripple') {
      const room = Math.min(Math.max(g.w, g.h) * 0.55, rect.left + x - 12, window.innerWidth - rect.left - x - 12)
      for (let i = 0; i < (intensity > 1.3 ? 4 : 3); i++) {
        wave(x, y, paint, i * 0.16, Math.max(10, room) * (1 - i * 0.095), 1, 1.06 - i * 0.09, 1)
      }
    }
    else splash(g, x, y, paint, intensity)
    if (!layers.length) return stop()
    if (!raf) {
      active.value = true
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  onBeforeUnmount(stop)
  return { trigger, active, stop }
}
