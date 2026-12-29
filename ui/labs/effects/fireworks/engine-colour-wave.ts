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
}

interface Shell {
  x: number
  y: number
  radius: number
  /** Negative while it waits for its rocket */
  age: number
  /** Runs its whole course this many times faster */
  speed: number
  /** Unit directions and per-star variation, `STRIDE` numbers a star */
  stars: Float32Array
  count: number
  /** Stars start this far out, as a part of the radius */
  gap: number
  spin: number
  /** Direction the colour wave travels in */
  sx: number
  sy: number
  sz: number
  from: Paint
  to: Paint
  /** Smoke puffs as x, y, size and turn, relative to the radius; empty for none */
  smoke: number[]
  haze: HTMLCanvasElement
  edge?: Edge
}

/** Light the shell throws on the element: gradients that reach just past the side that faces it */
interface Edge { el: HTMLElement, outline?: SVGPathElement, first: CanvasGradient, second: CanvasGradient }

interface Rocket {
  x: number
  y: number
  tx: number
  ty: number
  age: number
  life: number
  paint: Paint
  edge?: Edge
}

interface Flash {
  x: number
  y: number
  radius: number
  age: number
  life: number
  paint: Paint
}

const STRIDE = 6
const DRAG = 4.4
const LIFE = 1.75
/** The first wave changes the colour, the second puts the stars out */
const TURN = [0.34, 0.82] as const
const FADE = [1.02, 1.55] as const
const SMOKE_LIFE = 2.3
const MAX_SHELLS = 14

const smooth = (t: number) => {
  const c = clamp(t, 0, 1)
  return c * c * (3 - 2 * c)
}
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

/** Drops the finished items in place */
function sweep<T>(list: T[], alive: (item: T) => boolean) {
  let w = 0
  for (const item of list) if (alive(item)) list[w++] = item
  list.length = w
}

/**
 * Draws two-colour shells on `canvas` around `target` (or another element under it).
 * The canvas overlays the target and should leave room around it, above all, for the shells.
 */
export function useColourWaveFireworks(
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
  let shells: Shell[] = []
  let rockets: Rocket[] = []
  let flashes: Flash[] = []
  // Result of `place`, so the hot loop allocates nothing
  let px = 0
  let py = 0
  let pz = 0
  // Outline of the element that was lit last, measured once a frame
  let outline: Path2D | undefined
  let outlined: Element | undefined

  /** Billowy puff: a few soft blobs, brightest on one side */
  function hazeOf(color: Rgb) {
    return sprite(128, (ctx, r) => {
      for (let i = 0; i < 16; i++) {
        const a = rand(0, Math.PI * 2)
        const d = Math.sqrt(Math.random()) * r * 0.5
        const size = r * rand(0.22, 0.46)
        const x = r + Math.cos(a) * d
        const y = r + Math.sin(a) * d
        const g = ctx.createRadialGradient(x, y, 0, x, y, size)
        g.addColorStop(0, rgba(color, 0.22))
        g.addColorStop(0.5, rgba(color, 0.09))
        g.addColorStop(1, rgba(color, 0))
        ctx.fillStyle = g
        ctx.fillRect(0, 0, r * 2, r * 2)
      }
    })
  }

  /** Where star `i` is `t` seconds after the shell opened, turning with the shell and seen in perspective */
  function place(s: Shell, i: number, t: number) {
    const o = i * STRIDE
    const e = s.gap + (1 - s.gap) * (1 - Math.exp(-DRAG * t))
    const c = Math.cos(s.spin * t)
    const n = Math.sin(s.spin * t)
    const dx = s.stars[o]!
    const dz = s.stars[o + 2]!
    pz = dz * c - dx * n
    const reach = s.radius * e * s.stars[o + 3]!
    const view = 1 + pz * 0.22
    px = s.x + (dx * c + dz * n) * reach * view
    py = s.y + s.stars[o + 1]! * reach * view + s.radius * 0.42 * (t - (1 - Math.exp(-DRAG * t)) / DRAG)
  }

  function makeShell(x: number, y: number, radius: number, count: number, from: Paint, to: Paint, color: Rgb, edge: Edge | undefined, o: { delay?: number, speed?: number, gap?: number, core?: boolean, smoke?: boolean } = {}): Shell {
    if (sparse) count = Math.ceil(count * 0.75)
    const inner = o.core ? Math.round(count * 0.3) : 0
    const total = count + inner
    const stars = new Float32Array(total * STRIDE)
    const golden = Math.PI * (3 - Math.sqrt(5))
    for (let i = 0; i < total; i++) {
      const of = i < count ? count : inner
      const j = i < count ? i : i - count
      const v = 1 - (2 * (j + 0.5)) / of
      const ring = Math.sqrt(1 - v * v)
      const a = j * golden + rand(-0.1, 0.1)
      // Tipped a little, so the rows of the sphere never line up with the screen
      const ry = v * 0.9 + ring * Math.sin(a) * 0.44
      const rz = ring * Math.sin(a) * 0.9 - v * 0.44
      stars.set([ring * Math.cos(a), ry, rz, (i < count ? 1 : 0.42) * rand(0.95, 1.04), Math.random(), i < count ? 0 : 1], i * STRIDE)
    }
    const a = rand(-0.6, 0.6) + (Math.random() < 0.5 ? 0 : Math.PI)
    const turn = sparse ? 2.1 : 1.05
    return {
      x, y, radius, count: total, stars, from, to, edge,
      age: -(o.delay ?? 0),
      speed: o.speed ?? 1,
      gap: o.gap ?? 0,
      spin: rand(0.35, 0.55) * (Math.random() < 0.5 ? -1 : 1),
      sx: Math.cos(a) * 0.86, sy: Math.sin(a) * 0.86, sz: 0.51,
      smoke: o.smoke ? Array.from({ length: sparse ? 3 : 6 }, (_, i) => [Math.cos(i * turn + a) * rand(0.4, 0.8), Math.sin(i * turn + a) * rand(0.35, 0.7), rand(0.45, 0.85), rand(0, 6)]).flat() : [],
      haze: hazeOf(color),
    }
  }

  /** How much light the shell gives: the flash, then the glow of its stars */
  function lightOf(t: number) {
    if (t < 0) return 0
    return Math.exp(-t * 9) + 0.4 * smooth(t / 0.1) * (1 - smooth((t - 0.7) / 0.8))
  }

  function outlineOf(cv: HTMLCanvasElement, { el, outline: shape }: Edge) {
    if (outline && outlined === (shape ?? el)) return outline
    const host = rectOf(cv, zoom)
    const matrix = shape?.getScreenCTM()
    if (shape && matrix) {
      outline = new Path2D()
      outline.addPath(new Path2D(shape.getAttribute('d') ?? ''), new DOMMatrix([matrix.a / zoom, matrix.b / zoom, matrix.c / zoom, matrix.d / zoom, matrix.e / zoom - host.left, matrix.f / zoom - host.top]))
      outlined = shape
      return outline
    }
    const rect = rectOf(el, zoom)
    const w = Math.max(0, rect.width - 1)
    const h = Math.max(0, rect.height - 1)
    outline = new Path2D()
    outline.roundRect(rect.left - host.left + 0.5, rect.top - host.top + 0.5, w, h, Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2))
    outlined = el
    return outline
  }

  function drawEdge(ctx: CanvasRenderingContext2D, edge: Edge | undefined, first: number, second: number) {
    if (!edge || Math.max(first, second) < 0.01) return
    const path = outlineOf(ctx.canvas, edge)
    ctx.lineWidth = 1.5
    for (let i = 0; i < 2; i++) {
      const a = i ? second : first
      if (a < 0.01) continue
      const paint = i ? edge.second : edge.first
      ctx.globalAlpha = Math.min(1, a)
      ctx.strokeStyle = paint
      ctx.stroke(path)
      ctx.globalAlpha = Math.min(1, a) * (dark ? 0.16 : 0.1)
      ctx.fillStyle = paint
      ctx.fill(path)
    }
  }

  function drawSmoke(ctx: CanvasRenderingContext2D, s: Shell, t: number) {
    if (!s.smoke.length || t < 0.02) return
    const lit = lightOf(t) * 0.55 + 0.16 * (1 - smooth((t - 0.8) / (SMOKE_LIFE - 0.8)))
    const e = 1 - Math.exp(-2.6 * t)
    ctx.globalAlpha = clamp(lit * smooth(t / 0.12) * (dark ? 0.42 : 0.26), 0, 1)
    for (let i = 0; i < s.smoke.length; i += 4) {
      const r = s.radius * s.smoke[i + 2]! * (0.35 + 0.65 * e + 0.12 * t)
      const x = s.x + s.smoke[i]! * s.radius * e + t * 5
      const y = s.y + s.smoke[i + 1]! * s.radius * e + t * 3
      ctx.drawImage(s.haze, x - r, y - r, r * 2, r * 2)
    }
  }

  function drawShell(ctx: CanvasRenderingContext2D, s: Shell, t: number) {
    const flash = Math.exp(-t * 11)
    light(ctx, s.from, s.x, s.y, Math.min(s.radius * 2.1, s.y), flash * (dark ? 1 : 0.45))
    if (t > LIFE) return
    // Long rays at first, short tails once the stars slow down
    const tail = 0.055 + 0.2 * (1 - smooth(t / 0.85))
    const size = clamp(s.radius / 50, 0.75, 1.25) * (sparse ? 1.15 : 1)
    for (let i = 0; i < s.count; i++) {
      const o = i * STRIDE
      const jitter = s.stars[o + 4]!
      const core = s.stars[o + 5]! > 0
      const along = (s.stars[o]! * s.sx + s.stars[o + 1]! * s.sy + s.stars[o + 2]! * s.sz) * 0.5 + 0.5
      const turn = (t - (TURN[0] + (TURN[1] - TURN[0]) * along) - jitter * 0.04) / 0.1
      const fade = (t - (FADE[0] + (FADE[1] - FADE[0]) * along) - jitter * 0.08) / 0.12
      if (fade > 1) continue
      const turned = turn > 0
      // Stars dim ahead of a wave and flare as it passes
      const flare = Math.exp(-turn * turn * 1.6) + (fade > 0 ? Math.exp(-fade * 3) * 1.1 : 0)
      const wait = 1 - 0.45 * smooth((turn + 2.5) / 2) * (turned ? 0 : 1)
      let a = clamp((0.78 + flare) * wait * (1 - smooth(fade)), 0, 1.4)
      if (t > 0.95 && Math.random() < 0.18) a *= 0.35
      // The inner sphere wears the colours the other way round
      const paint = turned === core ? s.from : s.to
      place(s, i, Math.max(0, t - tail))
      const x = px
      const y = py
      place(s, i, t)
      const near = 0.7 + 0.3 * pz
      const heat = clamp(t / 0.4, 0, 1)
      const shade = paint.ramp[clamp(((0.4 * heat - 0.35 * flare) * RAMP) | 0, 0, RAMP - 1)]!
      ctx.strokeStyle = paint.ramp[(0.4 * RAMP) | 0]!
      ctx.globalAlpha = Math.min(1, a * near * (dark ? 0.55 : 0.5))
      ctx.lineWidth = size * (1.1 + 0.5 * near)
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(px, py)
      ctx.stroke()
      const r = size * near * (1.15 + 0.5 * flare) * (core ? 0.85 : 1)
      if (dark) light(ctx, paint, px, py, r * 7, a * near)
      ctx.globalAlpha = Math.min(1, a * near * (dark ? 0.95 : 1.25))
      ctx.fillStyle = shade
      ctx.beginPath()
      ctx.arc(px, py, r * (dark ? 0.85 : 1.35), 0, Math.PI * 2)
      ctx.fill()
    }
  }

  function drawRocket(ctx: CanvasRenderingContext2D, r: Rocket) {
    const t = clamp(r.age / r.life, 0, 1)
    const burn = 1 - 0.75 * smooth((t - 0.75) / 0.25)
    const from = Math.max(0, t - 0.42 * (1 - t * 0.4))
    let x = 0
    let y = 0
    for (let i = 0; i <= 9; i++) {
      const f = i / 9
      const u = from + (t - from) * f
      const nx = r.x + (r.tx - r.x) * u
      const ny = r.y + (r.ty - r.y) * (1 - (1 - u) ** 2)
      if (i) {
        ctx.globalAlpha = f * f * burn
        ctx.strokeStyle = r.paint.ramp[((1 - f) * 0.7 * RAMP) | 0]!
        ctx.lineWidth = 0.4 + 1.9 * f
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(nx, ny)
        ctx.stroke()
      }
      x = nx
      y = ny
    }
    light(ctx, r.paint, x, y, dark ? 12 : 8, burn)
    // The launch lights the edge it leaves from
    drawEdge(ctx, r.edge, (1 - t) ** 3 * 0.9, 0)
  }

  function draw(ctx: CanvasRenderingContext2D, dt: number) {
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, width, height)
    if (dark) ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = 'round'
    outline = undefined

    for (const s of shells) {
      s.age += dt
      drawSmoke(ctx, s, s.age * s.speed)
    }
    for (const f of flashes) {
      f.age += dt
      const t = f.age / f.life
      if (t > 0 && t < 1) light(ctx, f.paint, f.x, f.y, f.radius * (0.75 + 0.25 * t), Math.sin(Math.PI * t) * (dark ? 0.8 : 0.5))
    }
    for (const r of rockets) {
      r.age += dt
      if (r.age >= 0 && r.age < r.life) drawRocket(ctx, r)
    }
    for (const s of shells) {
      if (s.age < 0) continue
      const t = s.age * s.speed
      const lit = lightOf(t)
      const turned = smooth((t - TURN[0]) / (TURN[1] - TURN[0]))
      drawEdge(ctx, s.edge, lit * (1 - turned), lit * turned * 1.3)
      drawShell(ctx, s, t)
    }
    bloom?.apply(ctx, width, height, dark, 1.1)

    sweep(flashes, f => f.age < f.life)
    sweep(rockets, r => r.age < r.life)
    sweep(shells, s => s.age * s.speed < (s.smoke.length ? SMOKE_LIFE : LIFE))
    return flashes.length + rockets.length + shells.length > 0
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
    shells = []
    rockets = []
    flashes = []
    paints = new Map()
    outline = outlined = undefined
    bloom?.release()
    bloom = undefined
    fade.reset()
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  /**
   * Fires fireworks. `origin` is in client coordinates: a rocket launches from the element's top edge above it
   * (from the top centre without one), a pop opens right there (at the element's centre without one).
   */
  function trigger(origin?: FireworksOrigin, burst: FireworksBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx || !el || typeof window === 'undefined') return
    if (!raf) sparse = levelOf(FIREWORKS_SUPPORT) !== 'full'
    const opts = toValue(options)
    const preset = burst.preset ?? 'rocket'
    const intensity = clamp(burst.intensity ?? opts.intensity ?? 1, 0, 2)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const host = cv.parentElement ?? el
    dark = isDark(host)
    const css = burst.color ?? opts.color ?? 'var(--ui-primary)'
    const fallback = { r: 96, g: 165, b: 250 }
    const color = resolveColor(host, css) ?? fallback
    const partner = drift(color, 1.7)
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

    // `depth` is how far the light reaches past the nearest point of the element
    const lit = (x: number, y: number, depth: number, a: Rgb, b: Rgb): Edge | undefined => {
      if (burst.outline === false) return
      const box = burst.outline ? rectOf(burst.outline, zoom) : rect
      const bx = box.left - hostRect.left
      const by = box.top - hostRect.top
      const dx = x - clamp(x, bx, bx + box.width)
      const dy = y - clamp(y, by, by + box.height)
      const near = Math.hypot(dx, dy)
      const gradient = (c: Rgb) => {
        const g = ctx.createRadialGradient(x, y, near, x, y, near + depth)
        g.addColorStop(0, rgba(dark ? mix(c, WHITE, 0.6) : c, 1))
        g.addColorStop(0.3, rgba(c, 0.55))
        g.addColorStop(1, rgba(c, 0))
        return g
      }
      return { el, outline: burst.outline || undefined, first: gradient(a), second: gradient(b) }
    }

    const fire = (x: number, tx: number, ty: number, radius: number, count: number, a: Rgb, b: Rgb, delay: number, core: boolean) => {
      if (shells.length >= MAX_SHELLS) return
      const from = paintOf(a)
      if (reduced) {
        flashes.push({ x: tx, y: ty, radius: Math.min(radius * 1.7, ty), age: -delay, life: 0.8, paint: from })
        return
      }
      const life = clamp(0.3 + (oy - ty) / 560, 0.34, 0.7)
      rockets.push({ x, y: oy, tx, ty, age: -delay, life, paint: from, edge: lit(x, oy - 24, 34, a, a) })
      shells.push(makeShell(tx, ty, radius, count, from, paintOf(b), dark ? mix(a, WHITE, 0.25) : a, lit(tx, ty, 40, a, b), { delay: delay + life * 0.96, core, smoke: true }))
    }

    if (preset === 'pop') {
      const x = at?.x ?? ox + rect.width / 2
      const y = at?.y ?? oy + rect.height / 2
      // Smaller near a side, so the stars land inside it
      const radius = clamp((Math.min(x - left, right - x) - 2) / 1.27, 18, 36 * size)
      const from = paintOf(color)
      if (reduced) flashes.push({ x, y, radius: radius * 1.6, age: 0, life: 0.5, paint: from })
      else if (shells.length < MAX_SHELLS) shells.push(makeShell(x, y, radius, Math.round(14 + 20 * intensity), from, paintOf(partner), color, lit(x, y, 60, color, partner), { speed: 2.3, gap: 0.38 }))
    }
    else if (preset === 'celebrate') {
      const list = opts.palette?.length ? opts.palette : [css, 'var(--ui-warning)', 'var(--ui-success)', 'var(--ui-error)']
      const colors = list.map(c => resolveColor(host, c) ?? fallback)
      const pick = (i: number) => colors[i % colors.length]!
      const mid = ox + rect.width / 2
      const place = (side: number, high: number, r: number, i: number, delay: number, core: boolean) => {
        const radius = Math.min(r * size, room * (core ? 0.38 : 0.27))
        const tx = clamp(mid + side * rect.width * 0.5 + rand(-6, 6), left + radius, right - radius)
        const ty = Math.max(top + radius * 1.1, oy - room * high)
        const other = colors.length > 1 ? pick(i + 1) : drift(pick(i), 1.7)
        fire(mid + side * rect.width * 0.36, tx, ty, radius, Math.round((core ? 78 : 44) * (0.4 + 0.6 * intensity)), pick(i), other, delay, core)
      }
      place(-0.78, rand(0.36, 0.42), 42, 1, 0, false)
      place(0.78, rand(0.36, 0.42), 42, 2, 0.1, false)
      place(0, 0.62, 66, 0, 0.5, true)
      if (intensity >= 0.6) {
        place(-0.92, rand(0.55, 0.64), 38, 3, 0.86, false)
        place(0.92, rand(0.55, 0.64), 38, 3, 0.96, false)
      }
    }
    else {
      const x = at ? clamp(at.x, ox + 6, ox + rect.width - 6) : ox + rect.width / 2
      const radius = Math.min(64 * size, room * 0.4)
      const tx = clamp(x + rand(-10, 10), left + radius, right - radius)
      fire(x, tx, Math.max(top + radius * 1.1, oy - room * 0.58), radius, Math.round(84 * (0.4 + 0.6 * intensity)), color, partner, 0, true)
    }
    // Out of view it ends at once
    sight ??= watchOnScreen(cv, on => on || stop())
    start()
  }

  onBeforeUnmount(stop)

  return { trigger, stop, active }
}
