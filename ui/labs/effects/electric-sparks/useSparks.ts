import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

export interface SparksOptions {
  /** Any CSS colour, `var(--ui-primary)` included */
  color?: string
  /** Scales the number of sparks and arcs, 0–2 */
  intensity?: number
  /** Play a short synthesised crackle */
  sound?: boolean
}

export interface SparksOrigin {
  x: number
  y: number
}

interface Rgb { r: number, g: number, b: number }
interface EdgePoint { x: number, y: number, nx: number, ny: number }

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  width: number
  ember: boolean
}

interface Arc {
  start: number
  length: number
  dir: 1 | -1
  delay: number
  age: number
  life: number
  fork: number
  points: { x: number, y: number }[]
}

interface Burst {
  w: number
  h: number
  radius: number
  perimeter: number
  /** Offset of the element inside the canvas, in CSS px */
  ox: number
  oy: number
  color: Rgb
  core: Rgb
  dark: boolean
  reduced: boolean
  age: number
}

const GRAVITY = 320
const DRAG = 3.2
const FLICKER = 0.26
const GLOW = 0.34
// Stepped on/off levels for the edge flicker, one per 30 ms
const FLICKER_STEPS = [1, 0.25, 0.9, 0.5, 1, 0.15, 0.75, 0.35, 0.6]

// One context for every instance; browsers cap how many may exist
let audio: AudioContext | undefined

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

/** Point and outward normal at arc length `s` along a rounded rect, clockwise from the top-left */
function edgeAt(b: Burst, s: number): EdgePoint {
  const { w, h, radius: r } = b
  const arc = (Math.PI / 2) * r
  const segs = [w - 2 * r, arc, h - 2 * r, arc, w - 2 * r, arc, h - 2 * r, arc]
  let d = ((s % b.perimeter) + b.perimeter) % b.perimeter
  let i = 0
  while (i < 7 && d > segs[i]!) d -= segs[i++]!
  const corner = (cx: number, cy: number, from: number) => {
    const a = from + (r ? d / r : 0)
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) }
  }
  switch (i) {
    case 0: return { x: r + d, y: 0, nx: 0, ny: -1 }
    case 1: return corner(w - r, r, -Math.PI / 2)
    case 2: return { x: w, y: r + d, nx: 1, ny: 0 }
    case 3: return corner(w - r, h - r, 0)
    case 4: return { x: w - r - d, y: h, nx: 0, ny: 1 }
    case 5: return corner(r, h - r, Math.PI / 2)
    case 6: return { x: 0, y: h - r - d, nx: -1, ny: 0 }
    default: return corner(r, r, Math.PI)
  }
}

function nearestEdge(b: Burst, x: number, y: number) {
  // Push presses inside the element out past the edge along the ray from its centre
  const dx = (x - b.w / 2) / (b.w / 2)
  const dy = (y - b.h / 2) / (b.h / 2)
  const k = 1.5 / Math.max(Math.abs(dx), Math.abs(dy), 0.01)
  if (k > 1) {
    x = b.w / 2 + dx * k * (b.w / 2)
    y = b.h / 2 + dy * k * (b.h / 2)
  }
  let best = 0
  let dist = Infinity
  for (let i = 0; i < 96; i++) {
    const s = (i / 96) * b.perimeter
    const p = edgeAt(b, s)
    const d = (p.x - x) ** 2 + (p.y - y) ** 2
    if (d < dist) {
      dist = d
      best = s
    }
  }
  return best
}

function roundRectPath(ctx: CanvasRenderingContext2D, b: Burst) {
  ctx.beginPath()
  ctx.roundRect(b.ox, b.oy, b.w, b.h, b.radius)
}

/** Short noise clicks through a band-pass, gated at random: a dry crackle */
function crackle(audio: AudioContext) {
  const len = Math.floor(audio.sampleRate * 0.28)
  const buffer = audio.createBuffer(1, len, audio.sampleRate)
  const data = buffer.getChannelData(0)
  let gate = 0
  for (let i = 0; i < len; i++) {
    if (gate <= 0 && Math.random() < 0.004) gate = Math.floor(audio.sampleRate * rand(0.002, 0.012))
    const fade = 1 - i / len
    data[i] = gate-- > 0 ? (Math.random() * 2 - 1) * fade : 0
  }
  const src = audio.createBufferSource()
  src.buffer = buffer
  const band = audio.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 3200
  band.Q.value = 0.8
  const gain = audio.createGain()
  gain.gain.value = 0.12
  src.connect(band).connect(gain).connect(audio.destination)
  src.start()
}

/**
 * Draws a short burst of sparks, crawling arcs and an edge flicker on `canvas` around `target`.
 * The canvas overlays the target and should leave room around it for the sparks.
 */
export function useSparks(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<SparksOptions> = {},
) {
  const active = ref(false)
  let burst: Burst | undefined
  let sparks: Spark[] = []
  let arcs: Arc[] = []
  let raf = 0
  let frame = 0
  let last = 0

  function measure(el: HTMLElement, cv: HTMLCanvasElement, reduced: boolean, color: Rgb, dark: boolean): Burst {
    const rect = el.getBoundingClientRect()
    const host = cv.getBoundingClientRect()
    const w = rect.width
    const h = rect.height
    const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2)
    const perimeter = 2 * (w + h - 4 * radius) + 2 * Math.PI * radius
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    cv.width = Math.round(host.width * dpr)
    cv.height = Math.round(host.height * dpr)
    cv.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0)
    const white = { r: 255, g: 255, b: 255 }
    const black = { r: 0, g: 0, b: 0 }
    return {
      w, h, radius, perimeter,
      ox: rect.left - host.left,
      oy: rect.top - host.top,
      color,
      core: dark ? mix(color, white, 0.72) : mix(color, black, 0.25),
      dark, reduced,
      age: 0,
    }
  }

  function spawn(b: Burst, origin: number | undefined, intensity: number) {
    const count = Math.round(30 * intensity)
    const pick = () => origin === undefined ? rand(0, b.perimeter) : origin + (Math.random() + Math.random() + Math.random() - 1.5) * b.perimeter * 0.22
    for (let i = 0; i < count; i++) {
      const p = edgeAt(b, pick())
      const ember = Math.random() < 0.18
      const speed = ember ? rand(40, 120) : rand(140, 460)
      // Mostly outward, with some sideways scatter
      const tx = -p.ny
      const ty = p.nx
      const side = rand(-0.7, 0.7)
      sparks.push({
        x: p.x, y: p.y,
        vx: (p.nx + tx * side) * speed,
        vy: (p.ny + ty * side) * speed - rand(0, 80),
        age: -rand(0, 0.06),
        life: ember ? rand(0.7, 1.1) : rand(0.25, 0.6),
        width: ember ? rand(1.4, 2.2) : rand(1, 1.8),
        ember,
      })
    }
    const arcCount = Math.max(1, Math.round(5 * intensity))
    for (let i = 0; i < arcCount; i++) {
      arcs.push({
        start: pick(),
        length: rand(18, 56),
        dir: Math.random() < 0.5 ? 1 : -1,
        delay: rand(0, 0.09),
        age: 0,
        life: rand(0.07, 0.17),
        fork: Math.random() < 0.45 ? rand(8, 22) : 0,
        points: [],
      })
    }
  }

  /** New jittered polyline along the edge; its head moves with age, so the arc crawls */
  function rollArc(b: Burst, a: Arc, local: number) {
    const progress = Math.min(1, local / a.life)
    const head = a.start + a.dir * a.length * progress * 1.6
    const pts: { x: number, y: number }[] = []
    const steps = Math.max(4, Math.round(a.length / 5))
    for (let i = 0; i <= steps; i++) {
      const p = edgeAt(b, head - a.dir * (a.length * i) / steps)
      const j = i === 0 || i === steps ? 0 : rand(-3.2, 3.2)
      pts.push({ x: p.x + p.nx * j, y: p.y + p.ny * j })
    }
    a.points = pts
    if (a.fork) {
      const p = edgeAt(b, head)
      const forkPts = [{ x: p.x, y: p.y }]
      for (let i = 1; i <= 3; i++) {
        const t = (a.fork * i) / 3
        forkPts.push({ x: p.x + p.nx * t + rand(-4, 4), y: p.y + p.ny * t + rand(-4, 4) })
      }
      a.points.push({ x: NaN, y: NaN }, ...forkPts)
    }
  }

  function strokePoly(ctx: CanvasRenderingContext2D, b: Burst, pts: { x: number, y: number }[]) {
    ctx.beginPath()
    let pen = false
    for (const p of pts) {
      if (Number.isNaN(p.x)) {
        pen = false
        continue
      }
      if (pen) ctx.lineTo(b.ox + p.x, b.oy + p.y)
      else ctx.moveTo(b.ox + p.x, b.oy + p.y)
      pen = true
    }
    ctx.stroke()
  }

  function draw(ctx: CanvasRenderingContext2D, b: Burst, dt: number) {
    const cv = ctx.canvas
    ctx.clearRect(0, 0, cv.width, cv.height)
    ctx.globalCompositeOperation = b.dark ? 'lighter' : 'source-over'
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const t = b.age

    // Edge: a stepped flicker, or one soft glow when motion is reduced
    const edge = b.reduced
      ? Math.max(0, 1 - t / GLOW) ** 2
      : t < FLICKER ? FLICKER_STEPS[Math.floor(t / 0.03) % FLICKER_STEPS.length]! * (1 - t / FLICKER) : 0
    if (edge > 0) {
      roundRectPath(ctx, b)
      ctx.strokeStyle = rgba(b.color, edge * 0.28)
      ctx.lineWidth = 7
      ctx.stroke()
      ctx.strokeStyle = rgba(b.core, edge * 0.9)
      ctx.lineWidth = 1.25
      ctx.stroke()
    }
    if (b.reduced) return t < GLOW

    for (const a of arcs) {
      a.age += dt
      const local = a.age - a.delay
      if (local < 0 || local > a.life) continue
      // Hold the shape for two frames at a time: reads as crackle, not wobble
      if (!a.points.length || frame % 2 === 0) rollArc(b, a, local)
      const fade = 1 - local / a.life
      ctx.strokeStyle = rgba(b.color, fade * 0.35)
      ctx.lineWidth = 4
      strokePoly(ctx, b, a.points)
      ctx.strokeStyle = rgba(b.core, fade)
      ctx.lineWidth = 1.2
      strokePoly(ctx, b, a.points)
    }

    for (const s of sparks) {
      s.age += dt
      if (s.age < 0 || s.age > s.life) continue
      const k = Math.exp(-DRAG * dt)
      s.vx *= k
      s.vy = s.vy * k + GRAVITY * dt * (s.ember ? 0.35 : 1)
      s.x += s.vx * dt
      s.y += s.vy * dt
      const life = s.age / s.life
      const alpha = (1 - life) ** 1.4 * (s.ember ? (Math.random() < 0.3 ? 0.25 : 1) : 1)
      const x = b.ox + s.x
      const y = b.oy + s.y
      if (s.ember) {
        ctx.fillStyle = rgba(b.color, alpha * 0.4)
        ctx.beginPath()
        ctx.arc(x, y, s.width * 2, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = rgba(b.core, alpha)
        ctx.beginPath()
        ctx.arc(x, y, s.width * 0.7, 0, Math.PI * 2)
        ctx.fill()
        continue
      }
      // Streak length follows speed, so sparks shorten as they slow and fall
      const tail = 0.03
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x - s.vx * tail, y - s.vy * tail)
      ctx.strokeStyle = rgba(b.color, alpha * 0.45)
      ctx.lineWidth = s.width * 2.6
      ctx.stroke()
      ctx.strokeStyle = rgba(life < 0.3 ? b.core : mix(b.core, b.color, 0.5), alpha)
      ctx.lineWidth = s.width * (1 - life * 0.5)
      ctx.stroke()
    }
    sparks = sparks.filter(s => s.age <= s.life)
    arcs = arcs.filter(a => a.age <= a.delay + a.life)
    return sparks.length > 0 || arcs.length > 0 || t < FLICKER
  }

  function tick(now: number) {
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx || !burst) return stop()
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
    last = now
    burst.age += dt
    frame++
    if (draw(ctx, burst, dt)) raf = requestAnimationFrame(tick)
    else stop()
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    sparks = []
    arcs = []
    burst = undefined
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  /** Fires a burst; with an origin in client coordinates it starts from the nearest point on the edge */
  function trigger(origin?: SparksOrigin) {
    const cv = canvas.value
    const el = target()
    if (!cv || !el || typeof window === 'undefined') return
    const opts = toValue(options)
    const intensity = Math.max(0, Math.min(2, opts.intensity ?? 1))
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const color = resolveColor(cv.parentElement ?? el, opts.color ?? 'var(--ui-primary)') ?? { r: 96, g: 165, b: 250 }
    const dark = isDark(cv.parentElement ?? el)
    // A burst while one runs keeps the sparks in flight and restarts the edge
    const next = measure(el, cv, reduced, color, dark)
    burst = next
    if (!reduced) {
      const rect = el.getBoundingClientRect()
      const s = origin ? nearestEdge(next, origin.x - rect.left, origin.y - rect.top) : undefined
      spawn(next, s, intensity)
    }
    if (opts.sound && !reduced) playSound()
    active.value = true
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  function playSound() {
    // Browsers only allow audio after a user gesture
    if (!(navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive) return
    const Ctx = window.AudioContext
    if (!Ctx) return
    audio ??= new Ctx()
    if (audio.state === 'suspended') void audio.resume()
    crackle(audio)
  }

  onBeforeUnmount(stop)

  return { trigger, stop, active }
}
