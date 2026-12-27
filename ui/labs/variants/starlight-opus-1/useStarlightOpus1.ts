import type { MaybeRefOrGetter, Ref } from 'vue'
import {
  clamp, distanceTo, figureAround, keep, mix, rand, rgba, smooth, sprite, TAU, topAt, useStarlightStage, WHITE,
  type Engine, type Figure, type Light, type Point, type Rgb, type Room, type Scene, type Shape, type StarlightOptions,
} from './starlight'

/** Everything drawn through the lens, prerendered per colour; tints are 0 main, 1 cool, 2 soft */
interface Optics {
  light: Light
  halo: HTMLCanvasElement[]
  core: HTMLCanvasElement[]
  /** An out-of-focus point: an even disc with a brighter rim */
  bokeh: HTMLCanvasElement[]
  /** A diffraction spike along x, dispersing from white to colour towards its ends */
  spike: HTMLCanvasElement[]
}

/** A mirror-like flake that tumbles and only flashes when it faces the light */
interface Flake {
  x: number
  y: number
  vx: number
  vy: number
  /** Distance from the focal plane, -1 to 1 */
  z: number
  angle: number
  spin: number
  size: number
  tint: number
  age: number
  life: number
  /** It can come to rest on this top edge */
  on: Shape | undefined
  rest: boolean
  optics: Optics
}

interface Comet {
  x: Float32Array
  y: Float32Array
  length: number
  age: number
  /** How far along the path flakes have been shed, in px */
  shed: number
  shape: Shape
  room: Room
  power: number
  optics: Optics
  /** Where it is now and how bright */
  head: Point
  glow: number
}

/** The ionised train a meteor leaves behind: it hangs in the air and is pulled out of shape */
interface Train { x: Float32Array, y: Float32Array, n: number, born: Float32Array, age: number, optics: Optics }

interface Gleam extends Point { age: number, life: number, size: number, reach: number, tint: number, phase: number, optics: Optics }

/** `field` holds the faint stars that belong to no figure */
interface Sky { figure: Figure, field: Point[], shape: Shape, tints: number[], phases: number[], age: number, shed: boolean[], power: number, optics: Optics }

const MAX_FLAKES = 340
const PATH = 72
const FLIGHT = 0.95
const TRAIN = 1.1
/** Every spike leans the same way, as they belong to the lens and not to the star */
const TILT = -0.2
const HOLD = 2.15
const FADE = 0.55

const ease = (t: number) => 1 - (1 - clamp(t)) ** 1.5

function opticsOf(light: Light): Optics {
  const { dark, core } = light
  const tints = [light.main, light.cool, light.soft]
  const disc = (c: Rgb) => {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 48
    const ctx = cv.getContext('2d')!
    const grad = ctx.createRadialGradient(24, 24, 0, 24, 24, 24)
    for (const [at, a] of [[0, 0.5], [0.68, 0.58], [0.82, 1], [0.9, 0.7], [1, 0]] as const) grad.addColorStop(at, rgba(c, a))
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 48, 48)
    return cv
  }
  const ray = (c: Rgb, end: Rgb) => {
    const w = 256
    const h = 16
    const cv = document.createElement('canvas')
    cv.width = w
    cv.height = h
    const ctx = cv.getContext('2d')!
    const img = ctx.createImageData(w, h)
    for (let x = 0; x < w; x++) {
      const t = Math.abs((x + 0.5) / w * 2 - 1)
      const along = (1 / (1 + (t * 5.5) ** 1.5) - 0.072) * 1.08
      const thick = 1.1 + 1.9 * (1 - t) ** 3
      const near = dark ? mix(core, c, smooth(0, 0.35, t)) : mix(c === light.main ? core : c, c, smooth(0, 0.6, t))
      const tone = mix(near, end, smooth(0.35, 0.85, t) * 0.8)
      for (let y = 0; y < h; y++) {
        const across = Math.exp(-(((y + 0.5 - h / 2) / thick) ** 2))
        const i = (y * w + x) * 4
        img.data[i] = tone.r
        img.data[i + 1] = tone.g
        img.data[i + 2] = tone.b
        img.data[i + 3] = clamp(along * across) * 255
      }
    }
    ctx.putImageData(img, 0, 0)
    return cv
  }
  return {
    light,
    halo: tints.map(c => sprite(96, () => c, t => (1 - t) ** 3.2 * 0.9)),
    core: tints.map(c => sprite(48, t => dark ? mix(mix(c, WHITE, 0.9), c, smooth(0.1, 0.6, t)) : mix(c === light.main ? core : c, c, smooth(0.2, 0.6, t)), t => t < 0.22 ? 1 : (1 - (t - 0.22) / 0.78) ** 2.6)),
    bokeh: tints.map(disc),
    spike: [ray(tints[0]!, tints[2]!), ray(tints[1]!, tints[2]!), ray(tints[2]!, tints[1]!)],
  }
}

function createEngine(): Engine {
  const cache = new Map<string, Optics>()
  const flakes: Flake[] = []
  const pool: Flake[] = []
  const comets: Comet[] = []
  const trains: Train[] = []
  const gleams: Gleam[] = []
  const skies: Sky[] = []

  function clear() {
    for (const list of [flakes, pool, comets, trains, gleams, skies]) list.length = 0
  }

  const tint = () => {
    const k = Math.random()
    return k < 0.6 ? 0 : k < 0.82 ? 1 : 2
  }

  function flake(o: Optics, x: number, y: number, vx: number, vy: number, life: number, on?: Shape) {
    if (flakes.length >= MAX_FLAKES) return
    const f = pool.pop() ?? {} as Flake
    f.x = x
    f.y = y
    f.vx = vx
    f.vy = vy
    f.z = rand(-1, 1)
    f.angle = rand(0, TAU)
    f.spin = rand(2.2, 7.5) * (Math.random() < 0.5 ? 1 : -1)
    f.size = 0.4 + 0.75 * Math.random() ** 1.8
    f.tint = tint()
    f.age = 0
    f.life = life
    f.on = on
    f.rest = false
    f.optics = o
    flakes.push(f)
  }

  function gleam(o: Optics, x: number, y: number, delay: number, size: number, reach: number, life: number, hue = tint()) {
    gleams.push({ x, y, age: -delay, life, size, reach, tint: hue, phase: rand(0, TAU), optics: o })
  }

  /** From the press it swings back, up and over the element and goes out beyond the far side */
  function launch(s: Scene, o: Optics) {
    const { shape, room, at } = s
    const mid = shape.x + shape.w / 2
    const dir = at.x < mid - 1 ? 1 : at.x > mid + 1 ? -1 : Math.random() < 0.5 ? 1 : -1
    const near = dir > 0 ? shape.x : shape.x + shape.w
    const far = dir > 0 ? shape.x + shape.w : shape.x
    const inX = (x: number) => clamp(x, room.left + 18, room.right - 18)
    const peak = Math.max(room.top + 16, shape.y - 62)
    const p1 = { x: near - dir * 46, y: shape.y + (peak - shape.y) * 1.1 }
    const p2 = { x: far - dir * 6, y: peak - (shape.y - peak) * 0.42 }
    const p3 = { x: inX(far + dir * 56), y: Math.min(room.bottom - 18, shape.y + Math.min(shape.h * 0.6, 34)) }
    const c: Comet = {
      x: new Float32Array(PATH + 1), y: new Float32Array(PATH + 1), length: 0, age: 0, shed: 0,
      shape, room, power: s.power, optics: o, head: { x: at.x, y: at.y }, glow: 0,
    }
    // Points at even distances, so the speed is ours to set
    const n = 160
    const raw = new Float32Array((n + 1) * 3)
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const u = 1 - t
      const x = inX(u ** 3 * at.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t ** 3 * p3.x)
      const y = Math.max(room.top + 14, u ** 3 * at.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t ** 3 * p3.y)
      raw[i * 3] = x
      raw[i * 3 + 1] = y
      if (i) c.length += Math.hypot(x - raw[i * 3 - 3]!, y - raw[i * 3 - 2]!)
      raw[i * 3 + 2] = c.length
    }
    for (let k = 0, i = 0; k <= PATH; k++) {
      const d = (k / PATH) * c.length
      while (i < n - 1 && raw[i * 3 + 5]! < d) i++
      const a = raw[i * 3 + 2]!
      const f = clamp((d - a) / (raw[i * 3 + 5]! - a || 1))
      c.x[k] = raw[i * 3]! + (raw[i * 3 + 3]! - raw[i * 3]!) * f
      c.y[k] = raw[i * 3 + 1]! + (raw[i * 3 + 4]! - raw[i * 3 + 1]!) * f
    }
    if (comets.length > 3) comets.shift()
    comets.push(c)
    const train: Train = { x: c.x.slice(), y: c.y.slice(), n: PATH + 1, born: new Float32Array(PATH + 1).fill(Infinity), age: 0, optics: o }
    if (trains.length > 3) trains.shift()
    trains.push(train)
  }

  function play(s: Scene) {
    let o = cache.get(s.light.key)
    if (!o) cache.set(s.light.key, o = opticsOf(s.light))
    if (s.preset === 'wish') return launch(s, o)
    if (s.preset === 'twinkle') {
      const { x, y } = s.at
      gleam(o, x, y, 0, 0.95 * Math.sqrt(s.power), 46, 0.62, 0)
      const n = Math.round(5 * s.power)
      const from = rand(0, TAU)
      for (let i = 0; i < n; i++) {
        const a = from + (i / n) * TAU + rand(-0.4, 0.4)
        const d = rand(17, 38)
        gleam(o, x + Math.cos(a) * d * 1.15, y + Math.sin(a) * d * 0.85, 0.08 + i * 0.055 + rand(0, 0.04), rand(0.34, 0.6), rand(14, 24), rand(0.36, 0.55))
      }
      for (let i = 0; i < Math.round(20 * s.power); i++) {
        const a = rand(0, TAU)
        const v = rand(30, 170)
        flake(o, x, y, Math.cos(a) * v, Math.sin(a) * v - 18, rand(0.6, 1.25))
      }
      return
    }
    const n = clamp(Math.round((s.shape.w + s.shape.h) / 42) + 1, 7, 10)
    const figure = figureAround(s.shape, s.room, n)
    const { room, shape } = s
    const field: Point[] = []
    for (let i = 0; i < 60 && field.length < 22 * s.power; i++) {
      const x = rand(Math.max(room.left, shape.x - 84) + 6, Math.min(room.right, shape.x + shape.w + 84) - 6)
      const y = rand(Math.max(room.top, shape.y - 84) + 6, Math.min(room.bottom, shape.y + shape.h + 84) - 6)
      if (distanceTo(shape, x, y) > 6 && figure.stars.every(p => Math.hypot(p.x - x, p.y - y) > 13)) field.push({ x, y })
    }
    skies.length = 0
    skies.push({
      figure, field, shape: s.shape, age: 0, power: s.power, optics: o,
      tints: figure.stars.map(tint),
      phases: figure.stars.map(() => rand(0, TAU)),
      shed: figure.links.map(() => false),
    })
  }

  function stamp(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, x: number, y: number, r: number, a: number) {
    if (a < 0.008) return
    ctx.globalAlpha = a > 1 ? 1 : a
    ctx.drawImage(img, x - r, y - r, r * 2, r * 2)
  }

  function spike(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, x: number, y: number, angle: number, half: number, thick: number, a: number) {
    if (a < 0.01 || half < 1) return
    ctx.globalAlpha = a > 1 ? 1 : a
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.drawImage(img, -half, -thick, half * 2, thick * 2)
    ctx.rotate(-angle)
    ctx.translate(-x, -y)
  }

  /** A point of light through a telescope: core, halo, four long spikes and four faint short ones */
  function star(ctx: CanvasRenderingContext2D, o: Optics, x: number, y: number, hue: number, size: number, level: number, reach: number) {
    if (level < 0.01) return
    const { dark } = o.light
    stamp(ctx, o.halo[hue]!, x, y, size * (22 + 12 * level), level * (dark ? 0.55 : 0.4))
    const thick = 3.4 * Math.sqrt(size) + 0.9
    const long = reach * (0.35 + 0.65 * level)
    spike(ctx, o.spike[hue]!, x, y, TILT, long, thick, level)
    spike(ctx, o.spike[hue]!, x, y, TILT + Math.PI / 2, long * 1.18, thick, level)
    spike(ctx, o.spike[hue]!, x, y, TILT + Math.PI / 4, long * 0.38, thick * 0.8, level * 0.5)
    spike(ctx, o.spike[hue]!, x, y, TILT - Math.PI / 4, long * 0.38, thick * 0.8, level * 0.5)
    stamp(ctx, o.core[hue]!, x, y, size * (3.6 + 2.6 * level), level * 1.2)
  }

  function flyComet(ctx: CanvasRenderingContext2D, c: Comet, train: Train | undefined, dt: number) {
    const { optics: o, x, y, room } = c
    c.age += dt
    const u = c.age / FLIGHT
    const d = c.length * ease(u)
    const at = Math.min(PATH, d / c.length * PATH)
    const i = Math.min(PATH - 1, at | 0)
    const f = at - i
    const px = c.head.x
    const py = c.head.y
    c.head.x = x[i]! + (x[i + 1]! - x[i]!) * f
    c.head.y = y[i]! + (y[i + 1]! - y[i]!) * f
    // It burns brightest just before it goes out
    c.glow = smooth(0, 0.12, u) * (0.72 + 0.62 * Math.exp(-(((u - 0.86) / 0.1) ** 2))) * (1 - smooth(0.9, 1.12, u)) * (0.94 + 0.06 * Math.sin(c.age * 71))
    if (u < 1) {
      const vx = (c.head.x - px) / dt
      const vy = (c.head.y - py) / dt
      const gap = 1.5 / c.power
      while (c.shed + gap < d) {
        c.shed += gap
        const k = Math.min(PATH, c.shed / c.length * PATH)
        const j = Math.min(PATH - 1, k | 0)
        const a = rand(0, TAU)
        const v = rand(4, 58)
        flake(o, x[j]! + (x[j + 1]! - x[j]!) * (k - j), y[j]! + (y[j + 1]! - y[j]!) * (k - j), vx * rand(0.05, 0.3) + Math.cos(a) * v, vy * rand(0.02, 0.2) + Math.sin(a) * v, rand(1.1, 2.7), c.shape)
      }
    }
    if (train) for (let k = 0; k <= i; k++) if (train.born[k] === Infinity) train.born[k] = train.age

    // The tail as one tapering run of light
    const tail = Math.min(d, 104 * Math.min(1, c.glow * 1.4))
    const steps = Math.ceil(tail / 1.7)
    for (let k = steps; k > 0; k--) {
      const t = k / steps
      const at2 = Math.max(0, (d - t * tail) / c.length * PATH)
      const j = Math.min(PATH - 1, at2 | 0)
      const tx = x[j]! + (x[j + 1]! - x[j]!) * (at2 - j)
      const ty = y[j]! + (y[j + 1]! - y[j]!) * (at2 - j)
      const dim = (1 - t) ** 1.7 * c.glow
      stamp(ctx, o.halo[t > 0.45 ? 2 : 0]!, tx, ty, 2 + 9 * (1 - t), dim * (o.light.dark ? 0.2 : 0.13))
      stamp(ctx, o.core[0]!, tx, ty, 0.7 + 2 * (1 - t) ** 1.4, dim * 0.8)
    }
    const inside = clamp(Math.min(c.head.x - room.left, room.right - c.head.x, c.head.y - room.top) / 14)
    star(ctx, o, c.head.x, c.head.y, 0, 1, c.glow * inside, 34 + 20 * c.glow)
    rim(ctx, c)
  }

  /** The element's edge catches the light of the star as it passes */
  function rim(ctx: CanvasRenderingContext2D, c: Comet) {
    const { shape: s, head, glow, optics: { light } } = c
    if (glow < 0.02) return
    const far = 105
    ctx.beginPath()
    ctx.roundRect(s.x, s.y, s.w, s.h, s.r)
    const lit = (color: Rgb, level: number, width: number) => {
      const grad = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, far)
      for (const [at, a] of [[0, 1], [0.35, 0.6], [0.7, 0.16], [1, 0]] as const) grad.addColorStop(at, rgba(color, a * level * Math.min(1, glow)))
      ctx.strokeStyle = grad
      ctx.lineWidth = width
      ctx.globalAlpha = 1
      ctx.stroke()
    }
    lit(light.main, 0.13, 7)
    lit(light.main, 0.24, 3.4)
    lit(light.dark ? mix(light.main, WHITE, 0.5) : light.main, 0.95, 1.2)
  }

  function drawTrain(ctx: CanvasRenderingContext2D, t: Train, dt: number, time: number) {
    t.age += dt
    const { light } = t.optics
    ctx.lineCap = 'butt'
    for (let i = 0; i < t.n; i++) {
      if (t.born[i]! > t.age) break
      drift(t.x[i]!, t.y[i]!, time)
      t.x[i] = t.x[i]! + AIR.x * dt * 1.5
      t.y[i] = t.y[i]! + (AIR.y * 1.5 + 5) * dt
    }
    for (let i = 1; i < t.n - 1; i++) {
      const age = t.age - t.born[i]!
      if (!(age >= 0)) break
      const a = (1 - clamp(age / TRAIN)) ** 1.8 * smooth(0, 5, i)
      if (a < 0.02) continue
      ctx.beginPath()
      ctx.moveTo((t.x[i - 1]! + t.x[i]!) / 2, (t.y[i - 1]! + t.y[i]!) / 2)
      ctx.quadraticCurveTo(t.x[i]!, t.y[i]!, (t.x[i]! + t.x[i + 1]!) / 2, (t.y[i]! + t.y[i + 1]!) / 2)
      ctx.strokeStyle = rgba(age < 0.3 ? light.main : light.soft)
      ctx.globalAlpha = a * 0.09
      ctx.lineWidth = 3.5 + age * 6
      ctx.stroke()
      ctx.globalAlpha = a * 0.26
      ctx.lineWidth = 0.8 + age * 0.6
      ctx.stroke()
    }
  }

  const AIR = { x: 0, y: 0 }
  /** Slow, swirling air in px/s; divergence free, so dust neither clumps nor thins out */
  function drift(x: number, y: number, time: number) {
    AIR.x = 9 * Math.cos(y * 0.041 + time * 0.8) + 7 * Math.sin(y * 0.083 - x * 0.03 + time * 1.3)
    AIR.y = 7 * Math.sin(x * 0.037 - time * 0.7) + 2.5 * Math.sin(y * 0.083 - x * 0.03 + time * 1.3)
  }

  function drawFlake(ctx: CanvasRenderingContext2D, f: Flake, dt: number, time: number) {
    f.age += dt
    if (f.age >= f.life) return
    const o = f.optics
    f.angle += f.spin * dt
    const face = Math.cos(f.angle)
    if (!f.rest) {
      drift(f.x + f.z * 40, f.y, time)
      const k = 1 - Math.exp(-dt * 3.4)
      // A flake slips sideways while it lies flat, the way a leaf falls
      f.vx += (AIR.x + Math.sin(f.angle) * 9 - f.vx) * k
      f.vy += (AIR.y + 15 + 9 * face * face - f.vy) * k
      const from = f.y
      f.x += f.vx * dt
      f.y += f.vy * dt
      if (f.on && f.vy > 0 && Math.abs(f.z) < 0.7) {
        const top = topAt(f.on, f.x)
        if (top !== undefined && from <= top && f.y >= top) {
          f.y = top - 0.4
          f.rest = true
          f.z = 0
          f.spin = rand(3, 6)
          f.life = Math.max(f.life, f.age + rand(0.5, 1.5))
        }
      }
    }
    const fade = smooth(0, 0.08, f.age) * (1 - smooth(0.55, 1, f.age / f.life))
    let lit = 1
    for (const c of comets) {
      const d2 = (c.head.x - f.x) ** 2 + (c.head.y - f.y) ** 2
      lit += c.glow * 1.7 / (1 + d2 / 1500)
    }
    const glint = Math.abs(face) ** 14
    const { dark } = o.light
    const level = fade * lit * (0.13 + 0.95 * glint)
    const blur = Math.abs(f.z)
    if (blur > 0.72) {
      const r = 2 + 9 * (blur - 0.72) * (1 + f.size)
      return stamp(ctx, o.bokeh[f.tint]!, f.x, f.y, r, level * (dark ? 0.34 : 0.26))
    }
    const r = f.size * (1.1 + blur * 1.2)
    stamp(ctx, o.halo[f.tint]!, f.x, f.y, r * (4 + 5 * glint), level * (dark ? 0.34 : 0.22))
    stamp(ctx, o.core[f.tint]!, f.x, f.y, r * (1.25 + 0.7 * glint), level * (dark ? 1.15 : 1.4) / (1 + blur * 0.8))
    const flare = (level - 0.42) * (1 - blur)
    if (flare > 0) {
      const long = f.size * (5 + 11 * Math.min(1.4, flare))
      spike(ctx, o.spike[f.tint]!, f.x, f.y, TILT, long, 1.9, flare * 1.5)
      spike(ctx, o.spike[f.tint]!, f.x, f.y, TILT + Math.PI / 2, long * 1.15, 1.9, flare * 1.5)
    }
  }

  const shimmer = (time: number, phase: number) => 0.88 + 0.08 * Math.sin(time * 17 + phase) + 0.07 * Math.sin(time * 29 + phase * 2.3)

  function drawSky(ctx: CanvasRenderingContext2D, k: Sky, dt: number, time: number) {
    k.age += dt
    const { figure: { stars, links }, optics: o, shape: s, tints } = k
    const { light } = o
    const wane = (i: number) => k.age - HOLD - i * 0.045
    ctx.save()
    // The figure stands in the sky behind the element
    ctx.beginPath()
    ctx.rect(-1e4, -1e4, 2e4, 2e4)
    ctx.roundRect(s.x, s.y, s.w, s.h, s.r)
    ctx.clip('evenodd')
    ctx.lineCap = 'round'
    k.field.forEach((p, i) => {
      const own = i * 2.4
      const a = smooth(0, 0.5, k.age - (i % 7) * 0.08) * (1 - smooth(-0.1, FADE + 0.2, wane(i % 6))) * (0.4 + 0.6 * Math.sin(k.age * (1.6 + (i % 5) * 0.4) + own) ** 2)
      stamp(ctx, o.halo[i % 3]!, p.x, p.y, 5, a * 0.3)
      stamp(ctx, o.core[i % 3]!, p.x, p.y, 0.8 + (i % 3) * 0.25, a * 0.75)
    })
    links.forEach(([a, b], i) => {
      const p = stars[a]!
      const q = stars[b]!
      const len = Math.hypot(q.x - p.x, q.y - p.y)
      const cx = (q.x - p.x) / len
      const cy = (q.y - p.y) / len
      const grown = 1 - (1 - clamp((k.age - 0.42 - i * 0.1) / 0.26)) ** 2
      const end = wane(i)
      if (end > 0 && !k.shed[i]) {
        k.shed[i] = true
        for (let d = 5; d < len - 4; d += 3.4 / k.power) {
          flake(o, p.x + cx * d + rand(-1.5, 1.5), p.y + cy * d + rand(-1.5, 1.5), rand(-26, 26), rand(-34, 14), rand(0.8, 1.9), s)
          // Mostly in focus, so the line falls apart into points
          flakes[flakes.length - 1]!.z *= 0.76
        }
      }
      const a1 = 1 - clamp(end / 0.35)
      if (grown <= 0 || a1 <= 0) return
      const from = 5 + p.size * 2
      const to = from + (len - from - 5 - q.size * 2) * grown
      ctx.beginPath()
      ctx.moveTo(p.x + cx * from, p.y + cy * from)
      ctx.lineTo(p.x + cx * to, p.y + cy * to)
      const grad = ctx.createLinearGradient(p.x, p.y, q.x, q.y)
      const tone = [light.main, light.cool, light.soft]
      grad.addColorStop(0, rgba(tone[tints[a]!]!))
      grad.addColorStop(1, rgba(tone[tints[b]!]!))
      ctx.strokeStyle = grad
      ctx.globalAlpha = a1 * (light.dark ? 0.1 : 0.12)
      ctx.lineWidth = 4
      ctx.stroke()
      ctx.globalAlpha = a1 * (light.dark ? 0.5 : 0.62)
      ctx.lineWidth = 0.9
      ctx.stroke()
      if (grown < 1) star(ctx, o, p.x + cx * to, p.y + cy * to, 0, 0.32, 0.8, 9)
    })
    stars.forEach((p, i) => {
      const born = k.age - i * 0.055
      const end = wane(i)
      if (born <= 0 || end > FADE) return
      const bloom = Math.exp(-born * 5.5)
      const last = end > 0 ? Math.exp(-(((end - 0.1) / 0.09) ** 2)) * 0.45 : 0
      const level = smooth(0, 0.07, born) * (0.62 + 0.55 * bloom + last) * (1 - smooth(0.12, FADE, end)) * shimmer(time, k.phases[i]!)
      star(ctx, o, p.x, p.y, tints[i]!, p.size * 0.72, level, 24 * p.size + 14 * bloom + 12 * last)
    })
    ctx.restore()
  }

  function frame(ctx: CanvasRenderingContext2D, dt: number, time: number) {
    for (const t of trains) drawTrain(ctx, t, dt, time)
    for (const k of skies) drawSky(ctx, k, dt, time)
    for (const c of comets) flyComet(ctx, c, trains[trains.length - comets.length + comets.indexOf(c)], dt)
    for (const f of flakes) drawFlake(ctx, f, dt, time)
    for (const g of gleams) {
      g.age += dt
      const t = g.age / g.life
      if (t <= 0 || t >= 1) continue
      const level = smooth(0, 0.13, t) * (1 - smooth(0.12, 1, t)) * shimmer(time, g.phase) * 1.25
      star(ctx, g.optics, g.x, g.y, g.tint, g.size, level, g.reach)
    }
    keep(flakes, (f) => {
      if (f.age < f.life) return true
      pool.push(f)
      return false
    })
    keep(comets, c => c.age < FLIGHT * 1.14)
    keep(trains, t => t.age < FLIGHT + TRAIN)
    keep(gleams, g => g.age < g.life)
    keep(skies, k => k.age < HOLD + k.figure.stars.length * 0.045 + FADE)
    return flakes.length + comets.length + trains.length + gleams.length + skies.length > 0
  }

  return { play, frame, clear }
}

/**
 * Starlight as a telescope sees it: diffraction spikes, points out of focus and tumbling flakes that flash
 * as they face the light. The canvas overlays the target and should leave room around it.
 */
export function useStarlightOpus1(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<StarlightOptions> = {},
) {
  return useStarlightStage(canvas, target, options, createEngine())
}
