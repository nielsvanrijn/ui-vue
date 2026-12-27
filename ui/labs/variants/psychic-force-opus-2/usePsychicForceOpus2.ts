import type { MaybeRefOrGetter, Ref } from 'vue'
import { clamp01, edgeAt, GATHER, LENGTH, liftAt, mix, noise, rand, RELEASE, rgba, smooth, TAU, usePsychicField, type Burst, type Engine, type Frame, type PsychicOptions, type Rgb, type Shape, type Subject } from './field'

export type { PsychicBurst, PsychicOptions, PsychicOrigin, PsychicPreset } from './field'

/** A scarf of threads that circles the element close to its outline, its tail lifting off */
interface Veil {
  s: Subject
  at: number
  seed: number
  age: number
  life: number
  /** Length, as a share of the way round */
  long: number
  wide: number
  speed: number
  /** Colour position between the shadow side and the warm side */
  tone: number
}

interface Mote { veil: number, along: number, speed: number, size: number }

const THREADS = 15
const MAX_POINTS = 260
const MAX_VEILS = 40

// Scratch for one sheet: its centre line, half width, twist, light and whether it is hidden there
const X = new Float32Array(MAX_POINTS)
const Y = new Float32Array(MAX_POINTS)
const NX = new Float32Array(MAX_POINTS)
const NY = new Float32Array(MAX_POINTS)
const WIDE = new Float32Array(MAX_POINTS)
const TWIST = new Float32Array(MAX_POINTS)
const LIGHT = new Float32Array(MAX_POINTS)
const HIDDEN = new Uint8Array(MAX_POINTS)
const SIN = new Float32Array(MAX_POINTS)
const COS = new Float32Array(MAX_POINTS)
const point = { x: 0, y: 0, nx: 0, ny: 0 }

function createSilk(): Engine {
  const veils: Veil[] = []
  const motes: Mote[] = []
  const haze: HTMLCanvasElement[] = []
  let dark = true

  /**
   * Strokes the sheet in the scratch arrays. Every thread sits on a curved cross-section that turns along the
   * sheet, so threads crowd together where it folds and the folds light up by themselves.
   */
  function sheet(ctx: CanvasRenderingContext2D, n: number, threads: number, light: CanvasGradient, width: number, curve = 1.35) {
    for (let i = 0; i < n; i++) {
      SIN[i] = Math.sin(TWIST[i]!) * WIDE[i]!
      COS[i] = Math.cos(TWIST[i]!) * WIDE[i]!
    }
    ctx.lineWidth = width
    ctx.strokeStyle = light
    ctx.beginPath()
    for (let k = 0; k < threads; k++) {
      const u = (k / (threads - 1) * 2 - 1) * curve
      const cu = Math.cos(u)
      const su = Math.sin(u)
      let pen = false
      for (let i = 0; i < n; i++) {
        if (HIDDEN[i]) {
          pen = false
          continue
        }
        const off = SIN[i]! * cu + COS[i]! * su
        const x = X[i]! + NX[i]! * off
        const y = Y[i]! + NY[i]! * off
        if (pen) ctx.lineTo(x, y)
        else ctx.moveTo(x, y)
        pen = true
      }
    }
    ctx.stroke()
  }

  /** The sheet's light as a gradient round a point, for sheets that circle it */
  function around(ctx: CanvasRenderingContext2D, cx: number, cy: number, n: number, from: Rgb, to: Rgb, closed: boolean) {
    const g = ctx.createConicGradient(-Math.PI, cx, cy)
    const every = Math.max(1, Math.round(n / 40))
    let first = 2
    let last = -1
    let head = ''
    let tail = ''
    for (let i = 0; i < n; i += every) {
      const at = clamp01((Math.atan2(Y[i]! - cy, X[i]! - cx) + Math.PI) / TAU)
      const c = rgba(mix(from, to, closed ? 0.5 - 0.5 * Math.cos(i / (n - 1) * TAU) : i / n), LIGHT[i]!)
      g.addColorStop(at, c)
      if (at < first) {
        first = at
        head = c
      }
      if (at > last) {
        last = at
        tail = c
      }
    }
    g.addColorStop(0, head)
    g.addColorStop(1, closed ? head : tail)
    return g
  }

  /** The same for sheets that run towards or away from a point */
  function outwards(ctx: CanvasRenderingContext2D, cx: number, cy: number, n: number, from: Rgb, to: Rgb) {
    const reach = Math.max(1, Math.hypot(X[0]! - cx, Y[0]! - cy), Math.hypot(X[n - 1]! - cx, Y[n - 1]! - cy))
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, reach)
    for (let i = 0; i < n; i += 3) g.addColorStop(clamp01(Math.hypot(X[i]! - cx, Y[i]! - cy) / reach), rgba(mix(from, to, i / n), LIGHT[i]!))
    return g
  }

  /** Normals of an open centre line */
  function normals(n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1)
      const b = Math.min(n - 1, i + 1)
      const dx = X[b]! - X[a]!
      const dy = Y[b]! - Y[a]!
      const len = Math.hypot(dx, dy) || 1
      NX[i] = -dy / len
      NY[i] = dx / len
    }
  }

  const colour = (s: Subject, t: number): Rgb => t < 0.5 ? mix(s.ink.deep, s.ink.base, t * 2) : mix(s.ink.base, s.ink.warm, t * 2 - 1)

  function grow(s: Subject, life: number, age: number) {
    veils.push({ s, at: Math.random(), seed: rand(0, 200), age, life, long: rand(0.3, 0.62), wide: rand(0.65, 1.3), speed: rand(0.07, 0.14), tone: rand(0.05, 0.95) })
  }

  /** The outline moved out by `by` px, its corners rounder the further it goes */
  function widen(g: Shape, by: number, round: number): Shape {
    const w = g.w + by * 2
    const h = g.h + by * 2
    const r = Math.min(h / 2, w / 2, g.r + by * round)
    return { w, h, r, perimeter: 2 * (w + h - 4 * r) + TAU * r }
  }

  /** How hard a shockwave is blowing past the outline right now */
  function gust(s: Subject) {
    let g = 0
    for (const b of s.bursts) {
      const t = b.preset === 'pulse' ? b.age : b.preset === 'focus' ? b.age - RELEASE : -1
      if (t >= 0) g = Math.max(g, smooth(0.02, 0.16, t) * (1 - smooth(0.2, 1, t)) * b.power)
    }
    return g
  }

  function drawVeil(f: Frame, v: Veil, wind: number, index: number) {
    const { s } = v
    const power = Math.max(s.aura, s.lift * 0.8, wind * 0.4)
    const show = Math.sin(clamp01(v.age / v.life) * Math.PI) ** 0.7 * smooth(0, 0.25, power)
    if (show < 0.02) return
    const ring = widen(s.shape, 13, 1.7)
    const long = Math.min(ring.perimeter * v.long, 420) * (0.6 + 0.4 * power)
    const n = Math.max(24, Math.min(110, Math.round(long / 4.5)))
    const t = f.time
    v.at += f.dt * v.speed * (0.7 + 0.6 * power + s.lift * 2.2) * Math.min(1, 700 / ring.perimeter)
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1)
      edgeAt(ring, v.at * ring.perimeter - u * long, point)
      const { x, y, nx, ny } = point
      const top = clamp01(0.5 - y / ring.h)
      const drift = noise(x * 0.012 + v.seed, y * 0.012 + t * 0.32)
      const billow = noise(u * 2.2 + v.seed + 60, t * 0.3)
      const off = -9 + (6 + 17 * power * (0.5 + 0.7 * top)) * (0.35 + u * 1.15 + drift * 0.65) + wind * 14
      X[i] = s.x + s.pose.x + x + nx * off
      Y[i] = s.y + s.pose.y + y + ny * off - u * u * 12 * power
      HIDDEN[i] = 0
      WIDE[i] = (0.8 + (4 + 10 * power) * Math.sin(Math.min(1, u * 1.06 + 0.02) * Math.PI) ** 0.8 * (0.75 + 0.4 * billow)) * v.wide * (1 + wind * 0.4)
      TWIST[i] = v.seed + u * 4.4 + billow * 1.7 + t * 0.5
      LIGHT[i] = show * smooth(0, 0.16, u) * (1 - smooth(0.42, 1, u)) * (0.28 + 0.42 * power + wind * 0.2)
    }
    normals(n)
    sheet(f.ctx, n, THREADS, around(f.ctx, s.x, s.y, n, colour(s, v.tone), colour(s, clamp01(v.tone + 0.4)), false), 0.62, 1.45)
    for (const m of motes) {
      if (m.veil !== index) continue
      const i = Math.min(n - 1, ((1 - m.along) * n) | 0)
      const off = Math.sin(TWIST[i]! + m.size) * WIDE[i]!
      spark(f.ctx, s, X[i]! + NX[i]! * off, Y[i]! + NY[i]! * off, m.size, show * Math.sin(m.along * Math.PI) ** 0.6 * power)
    }
  }

  /** A sheet wrapped round the whole outline, billowing highest along the top */
  function drawMantle(f: Frame, s: Subject, power: number, wind: number) {
    if (power < 0.02) return
    const { shape: g, pose } = s
    const n = Math.min(MAX_POINTS - 1, Math.round(g.perimeter / 3.5))
    const t = f.time
    for (let i = 0; i <= n; i++) {
      edgeAt(g, (i % n) / n * g.perimeter, point)
      const { x, y, nx, ny } = point
      const top = clamp01(0.5 - y / (g.h + 20))
      // Sampling by position keeps the sheet seamless where it closes
      const fill = noise(x * 0.018, y * 0.018 + t * 0.5) * 0.5 + 0.5
      const tall = (1.5 + 9 * power * fill * (0.65 + 0.75 * top)) * (1 + wind * 0.7)
      NX[i] = nx
      NY[i] = ny
      X[i] = s.x + pose.x + x + nx * (tall + 0.5)
      Y[i] = s.y + pose.y + y + ny * (tall + 0.5)
      HIDDEN[i] = 0
      WIDE[i] = tall
      TWIST[i] = noise(x * 0.016 + 90, y * 0.016 - t * 0.3) * 2.6 + t * 0.4
      LIGHT[i] = Math.min(1, power * 1.4) * (0.1 + 0.42 * fill * fill + wind * 0.2)
    }
    sheet(f.ctx, n + 1, 13, around(f.ctx, s.x, s.y, n + 1, colour(s, 0.3), colour(s, 0.75), true), 0.62, 1.5)
  }

  /** Threads that hang from the floating element and run together below it, as if it stood on them */
  function drawStem(f: Frame, s: Subject) {
    if (s.lift < 0.02) return
    const { shape: g, pose } = s
    const n = 30
    const l = s.lift
    const long = Math.min(56, 32 + g.h * 0.4) * l
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1)
      X[i] = s.x + pose.x * (1 - u) + Math.sin(u * 4 - f.time * 2.6) * 3.5 * u
      Y[i] = s.y + pose.y + g.h / 2 + u * long
      NX[i] = 1
      NY[i] = 0
      HIDDEN[i] = 0
      WIDE[i] = (g.w / 2 - g.r * 0.5) * (1 - u) ** 2.4 + 5 * Math.sin(u * Math.PI)
      TWIST[i] = u * 5.5 - f.time * 2.2 * u
      LIGHT[i] = l * (1 - u) ** 0.9 * smooth(0, 0.12, u) * 0.6
    }
    const light = f.ctx.createLinearGradient(0, Y[0]!, 0, Y[n - 1]! + 0.01)
    for (let i = 0; i < n; i += 3) light.addColorStop(i / (n - 1), rgba(mix(colour(s, 0.7), colour(s, 0.25), i / n), LIGHT[i]!))
    light.addColorStop(1, rgba(colour(s, 0.25), 0))
    sheet(f.ctx, n, 23, light, 0.65, 1.5)
  }

  function spark(ctx: CanvasRenderingContext2D, s: Subject, x: number, y: number, size: number, alpha: number) {
    if (alpha < 0.02) return
    for (const [r, a, c] of dark ? [[3.6, 0.1, s.ink.base], [2, 0.3, s.ink.warm], [0.75, 1, s.ink.core]] as const : [[2.4, 0.12, s.ink.base], [0.8, 0.95, s.ink.core]] as const) {
      ctx.fillStyle = rgba(c, alpha * a)
      ctx.beginPath()
      ctx.arc(x, y, r * size, 0, TAU)
      ctx.fill()
    }
  }

  /** A closed silk ring that leaves the press, takes the element's shape and flies on outwards */
  function drawRing(f: Frame, s: Subject, b: Burst, t: number, power: number, lag: number) {
    const life = clamp01((t - lag) / (LENGTH.pulse - 0.12 - lag))
    if (life <= 0 || life >= 1) return
    const { shape: g } = s
    const far = 58 * (1 - (1 - life) ** 2.4) - lag * 60
    const open = 1 - (1 - clamp01((t - lag) / 0.2)) ** 2.2
    const out = Math.max(0, far)
    const grown = { w: g.w + out * 2, h: g.h + out * 2, r: 0, perimeter: 0 }
    // The corners round off as it grows
    grown.r = Math.min(grown.h / 2, grown.w / 2, g.r + out * 2.1)
    grown.perimeter = 2 * (grown.w + grown.h - 4 * grown.r) + TAU * grown.r
    const n = Math.min(MAX_POINTS - 1, Math.round(grown.perimeter / 5))
    const fade = smooth(0, 0.05, life) * (1 - life) ** 1.35 * power
    for (let i = 0; i <= n; i++) {
      edgeAt(grown, (i % n) / n * grown.perimeter, point)
      const { nx, ny } = point
      X[i] = s.x + b.x * (1 - open) + point.x * open
      Y[i] = s.y + b.y * (1 - open) + point.y * open
      NX[i] = nx
      NY[i] = ny
      HIDDEN[i] = 0
      const sway = noise(point.x * 0.019 + b.seed + lag * 40, point.y * 0.019 + t * 0.9)
      const flick = noise(point.x * 0.024 + b.seed + 50, point.y * 0.024 + t * 1.3)
      WIDE[i] = (3 + 21 * life ** 0.7) * (0.75 + 0.5 * flick) * open
      TWIST[i] = sway * 2.7 + t * 2.2 + lag * 9
      LIGHT[i] = fade * 0.92 * (0.35 + 1.1 * (flick * 0.5 + 0.5))
    }
    sheet(f.ctx, n + 1, 17, around(f.ctx, s.x + b.x * (1 - open), s.y + b.y * (1 - open), n + 1, colour(s, 0.3 + lag), colour(s, 0.85 - lag), true), 0.7, 1.5)
  }

  /** A belt of silk that circles the floating element; its far side passes behind */
  function drawBelt(f: Frame, s: Subject, b: Burst, which: number) {
    const l = liftAt(b.age)
    if (l < 0.02) return
    const { shape: g, pose } = s
    const n = 110
    const t = b.age
    const a = g.w / 2 + 17 + which * 9 + (1 - l) * 26
    const c = Math.min(24, g.h * 0.32 + 6) * (which ? 0.75 : 1)
    const tilt = (which ? 0.15 : -0.17) + Math.sin(t * 1.3 + which * 2) * 0.06
    const drop = Math.min(6, g.h * 0.1) * (which ? -1 : 1)
    const ct = Math.cos(tilt)
    const st = Math.sin(tilt)
    const spin = t * (which ? -2.6 : 3.1) + b.seed
    for (let i = 0; i < n; i++) {
      const w = i / (n - 1) * TAU
      const ex = Math.cos(w) * a
      const ey = Math.sin(w) * c
      const x = ex * ct - ey * st
      const y = ex * st + ey * ct + drop
      X[i] = s.x + pose.x + x
      Y[i] = s.y + pose.y + y
      const len = Math.hypot(Math.cos(w) * c, Math.sin(w) * a) || 1
      const mx = Math.cos(w) * c / len
      const my = Math.sin(w) * a / len
      NX[i] = mx * ct - my * st
      NY[i] = mx * st + my * ct
      const z = Math.sin(w)
      HIDDEN[i] = z < 0 ? 1 : 0
      const run = 0.5 + 0.5 * Math.cos(w - spin)
      WIDE[i] = (2.5 + 6 * run) * l
      TWIST[i] = Math.sin(w + spin * 0.4) * 1.5 + Math.sin(w * 2 - spin) * 0.8 + t * 1.6
      LIGHT[i] = l * (0.08 + 0.92 * run ** 2.2) * (0.62 + 0.38 * z) * 0.8
    }
    const { ctx } = f
    const light = around(ctx, s.x + pose.x, s.y + pose.y + drop, n, colour(s, 0.4), colour(s, 0.9), true)
    sheet(ctx, n, 14, light, 0.7)
    // The far half again, but only where the element doesn't cover it
    let before = 1
    for (let i = 0; i < n; i++) {
      const far = HIDDEN[i]!
      // One point of overlap, so the halves join
      HIDDEN[i] = far || !before || i === n - 1 || HIDDEN[i + 1] ? 0 : 1
      before = far ? 0 : 1
    }
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, f.w, f.h)
    ctx.roundRect(s.x + pose.x - g.w / 2, s.y + pose.y - g.h / 2, g.w, g.h, g.r)
    ctx.clip('evenodd')
    sheet(ctx, n, 14, light, 0.7)
    ctx.restore()
  }

  /** Threads that spiral into the press, tighten to a knot, and whip out when it lets go */
  function drawFocus(f: Frame, s: Subject, b: Burst) {
    const { ctx } = f
    const px = s.x + s.pose.x + b.x
    const py = s.y + s.pose.y + b.y
    const n = 44
    if (b.age < RELEASE + 0.06) {
      const go = clamp01(b.age / GATHER)
      const arms = 15
      for (let k = 0; k < arms; k++) {
        const late = (k * 0.618) % 1 * 0.2
        // The head runs ahead to the knot, the tail follows and the arm is swallowed
        const head = 1 - (1 - clamp01((go - late) / 0.55)) ** 2
        const tail = clamp01((go - late - 0.26) / 0.52) ** 2
        if (head <= 0 || tail >= 0.99) continue
        const start = k / arms * TAU + b.seed
        const wide = 64 + 15 * Math.sin(k * 2.4 + b.seed)
        for (let i = 0; i < n; i++) {
          const v = i / (n - 1)
          const u = tail + (head - tail) * v
          const r = wide * (1 - u) ** 1.35 + 2.5
          const w = start + u ** 1.5 * 3.7 + b.age * 1.4
          X[i] = px + Math.cos(w) * r
          Y[i] = py + Math.sin(w) * r * 0.94
          HIDDEN[i] = 0
          WIDE[i] = (0.8 + 9 * (1 - u) ** 0.9 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.12)))
          TWIST[i] = u * 5 + k * 1.7 + b.age * 5
          LIGHT[i] = Math.sin(Math.PI * Math.min(1, v * 0.86 + 0.02)) ** 0.8 * (0.35 + 0.65 * u) * smooth(0, 0.12, go) * 0.75
        }
        normals(n)
        sheet(ctx, n, 10, outwards(ctx, px, py, n, colour(s, k % 3 * 0.35), colour(s, 0.9)), 0.65)
      }
      const knot = smooth(0.35, 1, go)
      if (knot > 0) {
        const squeeze = 1 - 0.45 * smooth(GATHER, RELEASE, b.age)
        for (let k = 0; k < 5; k++) {
          const lean = k / 5 * Math.PI + b.age * 3.2
          const flat = Math.sin(b.age * 7 + k * 1.9)
          const r = (6 + 7 * knot) * squeeze
          const m = 40
          for (let i = 0; i <= m; i++) {
            const w = i / m * TAU
            const ex = Math.cos(w)
            const ey = Math.sin(w) * flat
            NX[i] = ex * Math.cos(lean) - ey * Math.sin(lean)
            NY[i] = ex * Math.sin(lean) + ey * Math.cos(lean)
            X[i] = px + NX[i]! * r
            Y[i] = py + NY[i]! * r
            HIDDEN[i] = 0
            WIDE[i] = 2.3 * squeeze
            TWIST[i] = w * 2 + b.age * 12
            LIGHT[i] = knot * (0.34 + 0.2 * Math.sin(w + k + b.age * 15)) * (dark ? 1 : 0.9)
          }
          sheet(ctx, m + 1, 5, around(ctx, px, py, m + 1, s.ink.base, s.ink.warm, true), 0.7)
        }
        glow(ctx, s, px, py, 30 * squeeze * knot, knot * 0.8)
      }
      return
    }
    const t = b.age - RELEASE
    const life = clamp01(t / 0.95)
    if (life >= 1) return
    const arms = 22
    for (let k = 0; k < arms; k++) {
      const swift = 0.5 + 0.55 * ((k * 0.618 + b.seed) % 1)
      const base = (k + 0.3 * Math.sin(k * 5 + b.seed)) / arms * TAU
      const head = 80 * swift * (1 - (1 - life) ** 2.6)
      const tail = head * clamp01(life * 1.1) ** 2.2 * 0.8
      const bend = (0.5 + 1.1 * Math.sin(k * 3.3 + b.seed) ** 2)
      for (let i = 0; i < n; i++) {
        const v = i / (n - 1)
        const r = tail + (head - tail) * v
        const w = base + bend * (r / 80) ** 1.6 * (0.6 + life)
        X[i] = px + Math.cos(w) * r
        Y[i] = py + Math.sin(w) * r * 0.94 - life * life * 8
        HIDDEN[i] = 0
        WIDE[i] = 0.5 + 4.2 * (r / 80) * (0.4 + life) * Math.sin(Math.PI * (0.1 + v * 0.8))
        TWIST[i] = v * 3 + k * 2 + t * 5
        LIGHT[i] = Math.sin(Math.PI * Math.min(1, 0.06 + v * 0.92)) ** 0.7 * (1 - life) ** 1.2 * 0.85 * b.power
      }
      normals(n)
      sheet(ctx, n, 8, outwards(ctx, px, py, n, colour(s, 0.8), colour(s, k % 3 * 0.4)), 0.65)
    }
    glow(ctx, s, px, py, 46, (1 - clamp01(t / 0.3)) ** 2)
  }

  function glow(ctx: CanvasRenderingContext2D, s: Subject, x: number, y: number, r: number, alpha: number) {
    if (alpha <= 0.01 || r < 1) return
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    const k = alpha * (dark ? 1 : 0.4)
    g.addColorStop(0, rgba(s.ink.core, k))
    g.addColorStop(0.16, rgba(s.ink.warm, k * 0.55))
    g.addColorStop(0.45, rgba(s.ink.base, k * 0.18))
    g.addColorStop(1, rgba(s.ink.base, 0))
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, TAU)
    ctx.fill()
  }

  /** The outline hums where threads leave it */
  function hem(f: Frame, s: Subject, level: number) {
    if (level < 0.02) return
    const { ctx } = f
    const { shape: g, pose, ink } = s
    ctx.save()
    ctx.translate(s.x + pose.x, s.y + pose.y)
    ctx.rotate(pose.turn * Math.PI / 180)
    ctx.scale(pose.scale, pose.scale)
    for (const [w, a, c] of dark ? [[9, 0.06, ink.base], [4, 0.14, ink.base], [1.1, 0.75, ink.warm]] as const : [[7, 0.06, ink.base], [1.2, 0.7, ink.base]] as const) {
      ctx.lineWidth = w
      ctx.strokeStyle = rgba(c, a * level)
      ctx.beginPath()
      ctx.roundRect(-g.w / 2, -g.h / 2, g.w, g.h, g.r)
      ctx.stroke()
    }
    ctx.restore()
  }

  /** Halves the frame step by step, so even single threads spread into an even haze, and lays it back over itself */
  function shine(f: Frame) {
    const { ctx } = f
    let from: HTMLCanvasElement = ctx.canvas
    for (let i = 0; i < 4; i++) {
      const to = haze[i] ??= document.createElement('canvas')
      const w = Math.max(1, from.width >> 1)
      const h = Math.max(1, from.height >> 1)
      if (to.width !== w || to.height !== h) {
        to.width = w
        to.height = h
      }
      const soft = to.getContext('2d')
      if (!soft) return
      soft.globalCompositeOperation = 'copy'
      soft.drawImage(from, 0, 0, w, h)
      from = to
    }
    ctx.globalCompositeOperation = dark ? 'lighter' : 'destination-over'
    ctx.imageSmoothingQuality = 'high'
    ctx.globalAlpha = dark ? 0.55 : 0.4
    ctx.drawImage(haze[2]!, 0, 0, f.w, f.h)
    ctx.globalAlpha = dark ? 0.5 : 0.35
    ctx.drawImage(haze[3]!, 0, 0, f.w, f.h)
    ctx.globalAlpha = 1
  }

  return {
    draw(f, subjects) {
      const { ctx, dt } = f
      if (!subjects.length) {
        veils.length = motes.length = 0
        return false
      }
      dark = subjects[0]!.ink.dark
      ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
      ctx.lineCap = 'butt'
      ctx.lineJoin = 'round'
      for (const s of subjects) {
        const wind = gust(s)
        const power = Math.max(s.aura, s.lift * 0.8, wind * 0.45)
        const want = power > 0.02 ? Math.round(Math.min(11, 2.5 + s.shape.perimeter / 110) * (0.45 + 0.55 * power)) : 0
        let have = 0
        for (const v of veils) if (v.s === s) have++
        // A fresh aura starts with sheets of every age, so it doesn't breathe in unison
        while (have < want && veils.length < MAX_VEILS) {
          const life = rand(2.2, 4.4)
          grow(s, life, want - have > 2 ? rand(0, life * 0.6) : 0)
          have++
        }
        drawMantle(f, s, power, wind)
        drawStem(f, s)
        hem(f, s, Math.min(1, power * 0.95 + wind * 0.4))
        for (const b of s.bursts) {
          if (b.preset === 'lift') {
            drawBelt(f, s, b, 0)
            drawBelt(f, s, b, 1)
          }
          else if (b.preset === 'focus') drawFocus(f, s, b)
          const t = b.preset === 'pulse' ? b.age : b.preset === 'focus' ? b.age - RELEASE : -1
          if (t > 0) {
            drawRing(f, s, b, t, b.power, 0)
            drawRing(f, s, b, t, b.power * 0.6, 0.13)
          }
        }
      }
      while (motes.length < 26) motes.push({ veil: (Math.random() * MAX_VEILS) | 0, along: Math.random(), speed: rand(0.25, 0.6), size: rand(0.6, 1.3) })
      for (const m of motes) {
        m.along += m.speed * dt
        if (m.along < 1) continue
        m.along = 0
        m.veil = (Math.random() * veils.length) | 0
      }
      for (let i = veils.length - 1; i >= 0; i--) {
        const v = veils[i]!
        v.age += dt
        if (v.age > v.life || !subjects.includes(v.s)) veils.splice(i, 1)
        else drawVeil(f, v, gust(v.s), i)
      }
      shine(f)
      return false
    },
    clear() {
      veils.length = motes.length = 0
      haze.length = 0
    },
  }
}

/** The force as silk: folded sheets of fine threads on a flow field */
export function usePsychicForceOpus2(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<PsychicOptions> = {},
) {
  return usePsychicField(canvas, target, options, createSilk())
}
