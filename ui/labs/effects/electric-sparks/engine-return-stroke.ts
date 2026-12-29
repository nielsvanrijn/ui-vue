import type { MaybeRefOrGetter, Ref } from 'vue'
import { createBloom } from './bloom'
import { clamp01, edgeAt, JOLT, light, outline, rand, shakeAt, useOverlay, type EdgePoint, type Geometry, type Held, type Ink, type Scene, type Shot } from './overlay'
import type { SparksOptions } from './useSparks'

/** One jagged channel; branches start part of the way along their parent */
interface Channel {
  /** x, y pairs */
  pts: number[]
  depth: number
  /** Part of the leader's time in which this channel grows */
  from: number
  to: number
  /** Irregular pattern the cooling channel breaks up in */
  beads: number[]
}

interface Strike {
  g: Geometry
  ink: Ink
  channels: Channel[]
  age: number
  /** Seconds the leader needs to find its way */
  lead: number
  /** Moments of the strokes after the leader, and their power */
  strokes: { at: number, power: number }[]
  power: number
  /** Where the flash lights up the outline */
  x: number
  y: number
  /** Radius of that light in px, 0 for none */
  reach: number
  end: number
}

interface Spark {
  x: number
  y: number
  /** Follows the spark with a delay, which bends the streak */
  tx: number
  ty: number
  vx: number
  vy: number
  age: number
  life: number
  width: number
  gravity: number
  splits: boolean
  ink: Ink
}

interface Edge {
  g: Geometry
  ink: Ink
  age: number
  life: number
  power: number
  steps: boolean
  shake: number
}

const MAX_SPARKS = 170
const MAX_STRIKES = 22
const AFTERGLOW = 0.34
// On/off levels of a failing contact, one per 32 ms
const STUTTER = [1, 0.2, 0.85, 0.45, 1, 0.1, 0.7, 0.3, 0.5, 0.15, 0.35]

const beads = () => Array.from({ length: 10 }, (_, i) => i % 2 ? rand(0.3, 1.8) : rand(0.2, 1.7) ** 2)

/** Midpoint displacement: 2^levels + 1 offsets, about -1 to 1, with both ends at 0 */
function jagged(levels: number) {
  const n = 2 ** levels
  const out = new Array<number>(n + 1).fill(0)
  let amp = 0.6
  for (let step = n; step > 1; step /= 2) {
    for (let i = step / 2; i < n; i += step) out[i] = (out[i - step / 2]! + out[i + step / 2]!) / 2 + rand(-amp, amp)
    amp *= 0.68
  }
  return out
}

function createScene(): Scene {
  let strikes: Strike[] = []
  let sparks: Spark[] = []
  let edges: Edge[] = []
  const bloom = createBloom()
  const p: EdgePoint = { x: 0, y: 0, nx: 0, ny: 0 }
  let carryStrikes = 0
  let carrySparks = 0
  let clock = 0
  /** Part of the strikes and sparks a charge gives off on slow devices */
  let share = 1

  /** A channel that walks away from a point, forking on the way like a tree */
  function grow(out: Channel[], g: Geometry, x: number, y: number, angle: number, length: number, depth: number, from: number, to: number) {
    const pts = [x, y]
    const step = depth ? 3.2 : 4
    const n = Math.max(3, Math.round(length / step))
    let a = angle
    for (let i = 1; i <= n; i++) {
      // Small wander with a hard kink now and then, always pulled back to its heading
      a += (angle - a) * 0.35 + rand(-0.5, 0.5) + (Math.random() < 0.18 ? rand(-0.9, 0.9) : 0)
      x += Math.cos(a) * step
      y += Math.sin(a) * step
      if (x < 5 || y < 5 || x > g.cw - 5 || y > g.ch - 5) break
      pts.push(x, y)
      const u = i / n
      if (depth < 3 && u < 0.8 && Math.random() < (depth ? 0.1 : 0.2)) {
        const at = from + (to - from) * u
        grow(out, g, x, y, a + (Math.random() < 0.5 ? -1 : 1) * rand(0.4, 0.95), length * (1 - u) * rand(0.45, 0.85), depth + 1, at, at + (1 - at) * 0.8)
      }
    }
    out.push({ pts, depth, from, to, beads: beads() })
  }

  /** A channel that leaves the outline at `s`, bulges out and strikes it again `length` further on */
  function leap(out: Channel[], g: Geometry, s: number, length: number, bulge: number, jitter: number, branches: number) {
    const levels = Math.abs(length) > 60 ? 5 : 4
    const n = 2 ** levels
    const off = jagged(levels)
    const along = jagged(levels)
    // Long leaps wander further
    const wobble = jitter + Math.abs(length) * 0.045
    const peak = rand(0.3, 0.7)
    const pts: number[] = []
    for (let i = 0; i <= n; i++) {
      const u = i / n
      const v = u < peak ? u / peak : (1 - u) / (1 - peak)
      edgeAt(g, s + length * (u + along[i]! * 0.11), p)
      const o = Math.max(-2.5, bulge * v ** 0.7 + off[i]! * wobble)
      const x = p.x + p.nx * o
      const y = p.y + p.ny * o
      pts.push(x, y)
      if (i > 1 && i < n - 1 && Math.random() < branches / n) {
        grow(out, g, x, y, Math.atan2(p.ny, p.nx) + Math.sign(length) * rand(-0.2, 0.9), rand(0.5, 1) * (8 + bulge * 0.9), 1, u, Math.min(1, u + 0.5))
      }
    }
    out.push({ pts, depth: 0, from: 0, to: 1, beads: beads() })
  }

  function strike(g: Geometry, ink: Ink, channels: Channel[], power: number, delay: number, lead: number, restrikes: number, reach: number) {
    if (strikes.length >= MAX_STRIKES) return
    const main = channels[channels.length - 1]!.pts
    const strokes = [{ at: lead, power: 1 }]
    let at = lead
    for (let i = 0; i < restrikes; i++) {
      at += rand(0.045, 0.095)
      strokes.push({ at, power: rand(0.45, 0.85) })
    }
    const mid = Math.floor(main.length / 4) * 2
    strikes.push({ g, ink, channels, age: -delay, lead, strokes, power, reach, x: main[mid]!, y: main[mid + 1]!, end: at + AFTERGLOW })
  }

  function spark(ink: Ink, x: number, y: number, vx: number, vy: number, life: number, width: number, gravity: number, splits: boolean, delay = 0) {
    if (sparks.length >= MAX_SPARKS) return
    sparks.push({ x, y, tx: x, ty: y, vx, vy, age: -delay, life, width, gravity, splits, ink })
  }

  /** A spark off the outline, mostly along the normal */
  function shed(g: Geometry, ink: Ink, s: number, speed: number, life: number, lift: number, delay = 0) {
    edgeAt(g, s, p)
    const v = speed * rand(0.35, 1)
    const side = rand(-0.8, 0.8)
    spark(ink, p.x, p.y, (p.nx - p.ny * side) * v, (p.ny + p.nx * side) * v - rand(0, lift), life * rand(0.6, 1.2), rand(0.6, 1.4), 1, Math.random() < 0.4, delay)
  }

  function spawn({ preset, g, ink, intensity, x, y, s }: Shot) {
    const per = g.perimeter
    if (preset === 'tick') {
      const count = Math.max(2, Math.round(3 * intensity))
      for (let i = 0; i < count; i++) {
        const out: Channel[] = []
        grow(out, g, x, y, -Math.PI / 2 + (i - (count - 1) / 2) * 0.75 + rand(-0.25, 0.25), rand(13, 24), 1, 0, 1)
        strike(g, ink, out, 0.9, i * 0.012, 0.016, i ? 0 : 1, 0)
      }
      for (let i = 0; i < Math.round(7 * intensity); i++) {
        const a = -Math.PI / 2 + rand(-1.2, 1.2)
        const v = rand(90, 270)
        spark(ink, x, y, Math.cos(a) * v, Math.sin(a) * v, rand(0.25, 0.5), rand(0.8, 1.4), 1, Math.random() < 0.3)
      }
      return
    }
    if (preset === 'zap') {
      const at = s ?? rand(0, per)
      const out: Channel[] = []
      const dir = Math.random() < 0.5 ? -1 : 1
      leap(out, g, at - dir * 16, dir * Math.min(per * 0.3, rand(28, 46)), rand(6, 11), 3.5, 1.6)
      strike(g, ink, out, 0.85, 0, 0.03, 1, 46)
      for (let i = 0; i < 4; i++) shed(g, ink, at + rand(-10, 10), 190, 0.32, 20, 0.03)
      return
    }
    if (preset === 'fizzle') {
      edges.push({ g, ink, age: 0, life: 0.42, power: 0.75, steps: true, shake: 0 })
      const out: Channel[] = []
      leap(out, g, rand(0, per), 26, 4, 2.5, 0)
      strike(g, ink, out, 0.5, 0.02, 0.05, 0, 30)
      for (let i = 0; i < Math.round(12 * intensity); i++) shed(g, ink, rand(0, per), 70, 0.6, 10, rand(0, 0.12))
      return
    }
    if (preset === 'jolt') {
      edges.push({ g, ink, age: 0, life: JOLT * 0.8, power: 1, steps: true, shake: 6 })
      for (let i = 0; i < Math.max(2, Math.round(5 * intensity)); i++) {
        const out: Channel[] = []
        leap(out, g, rand(0, per), (i % 2 ? -1 : 1) * Math.min(per * 0.3, rand(24, 60)), rand(4, 10), 4.5, 1)
        strike(g, ink, out, 0.95, i * 0.045, 0.02, 1, 50)
      }
      for (let i = 0; i < Math.round(14 * intensity); i++) shed(g, ink, rand(0, per), 190, 0.5, 30, rand(0, 0.15))
      return
    }
    if (preset === 'trace') {
      // Leaders run round from one point both ways and light up the whole loop when they meet
      const spans = Math.max(4, Math.round(per / 78))
      const start = s ?? rand(0, per)
      for (let i = 0; i < spans; i++) {
        const order = Math.min(i, spans - 1 - i) / (spans / 2)
        const out: Channel[] = []
        const len = per / spans
        leap(out, g, start + i * len - 3, len + 6, rand(0, 9), 4.5, 2.2 * intensity)
        strike(g, ink, out, 1, order * 0.05, 0.11 - order * 0.05, i % 2 ? 2 : 1, 62)
      }
      edges.push({ g, ink, age: -0.1, life: 0.4, power: 0.9, steps: false, shake: 0 })
      for (let i = 0; i < Math.round(20 * intensity); i++) shed(g, ink, rand(0, per), 300, 0.5, 40, rand(0.1, 0.14))
      return
    }

    const at = () => s === undefined ? rand(0, per) : s + rand(-1, 1) * Math.min(per * 0.14, 72)
    const span = Math.min(per * 0.36, 150)
    // Small elements get shorter trees and fewer sparks, so they stay visible
    const size = Math.max(0.65, Math.min(1, per / 260))
    const leaps = Math.max(1, Math.round(2 * intensity))
    for (let i = 0; i < leaps; i++) {
      const out: Channel[] = []
      const dir = i % 2 ? -1 : 1
      const len = span * rand(0.55, 1) * (i > 1 ? 0.6 : 1)
      leap(out, g, at() - dir * len * rand(0.1, 0.5), dir * len, rand(9, 24) * (i > 1 ? 0.5 : 1), 7, 1.6)
      strike(g, ink, out, 1, i * rand(0.05, 0.09), 0.045, i ? 1 : 2, 90)
    }
    const trees = Math.max(1, Math.round(3 * intensity))
    for (let i = 0; i < trees; i++) {
      const out: Channel[] = []
      edgeAt(g, at(), p)
      grow(out, g, p.x, p.y, Math.atan2(p.ny, p.nx) + rand(-0.7, 0.7), rand(34, 60) * size, 0, 0, 1)
      strike(g, ink, out, 1, i * rand(0.04, 0.09), 0.045, i ? 0 : 1, 70)
    }
    edges.push({ g, ink, age: -0.04, life: 0.5, power: 0.55, steps: false, shake: 0 })
    for (let i = 0; i < Math.round(24 * intensity * size); i++) shed(g, ink, at() + rand(-12, 12), 400, 0.62, 90, 0.04 + rand(0, 0.07))
  }

  /** Path of a channel up to `part` of its length */
  function path(ctx: CanvasRenderingContext2D, pts: number[], part: number) {
    const last = pts.length / 2 - 1
    const end = last * part
    ctx.moveTo(pts[0]!, pts[1]!)
    for (let i = 1; i <= end; i++) ctx.lineTo(pts[i * 2]!, pts[i * 2 + 1]!)
    const i = Math.floor(end)
    if (i < last) {
      const f = end - i
      ctx.lineTo(pts[i * 2]! + (pts[i * 2 + 2]! - pts[i * 2]!) * f, pts[i * 2 + 1]! + (pts[i * 2 + 3]! - pts[i * 2 + 1]!) * f)
    }
  }

  function stroke(ctx: CanvasRenderingContext2D, style: string, width: number, alpha: number) {
    if (alpha <= 0.01) return
    ctx.strokeStyle = style
    ctx.lineWidth = width
    ctx.globalAlpha = Math.min(1, alpha)
    ctx.stroke()
  }

  function drawStrike(ctx: CanvasRenderingContext2D, k: Strike) {
    const { ink, age: t, lead } = k
    const { dark } = ink
    if (t < lead) {
      const f = t / lead
      for (const c of k.channels) {
        const part = clamp01((f - c.from) / (c.to - c.from))
        if (part <= 0) continue
        ctx.beginPath()
        path(ctx, c.pts, part)
        stroke(ctx, ink.color, 2, 0.3 * k.power)
        stroke(ctx, ink.hot, 0.7, 0.75 * k.power)
        if (part < 1) {
          const i = Math.floor((c.pts.length / 2 - 1) * part) * 2
          light(ctx, ink, c.pts[i]!, c.pts[i + 1]!, 5, 0.9)
        }
      }
      return
    }
    // Every stroke lights the main channel; only the first one reaches the branches fully
    let flash = 0
    let first = 0
    for (const stroke of k.strokes) {
      if (t < stroke.at) continue
      const level = stroke.power * Math.exp(-(t - stroke.at) / 0.032)
      flash += level
      if (!first) first = level
    }
    const since = t - lead
    const cool = Math.exp(-since / 0.13) * clamp01((k.end - t) / 0.12)
    for (const c of k.channels) {
      const main = c.depth === 0
      const hot = k.power * (main ? flash : first + (flash - first) * 0.3)
      const size = [1, 0.6, 0.4, 0.3][c.depth]!
      ctx.beginPath()
      path(ctx, c.pts, 1)
      stroke(ctx, ink.color, 6 * size, hot * 0.16)
      stroke(ctx, ink.hot, 2.4 * size, hot * (dark ? 0.45 : 0.4))
      // The cooling channel breaks up into beads
      if (since > 0.05) {
        const bead = Math.max(0.3, 9 - since * 34)
        const gap = (since - 0.05) * 38
        ctx.setLineDash(c.beads.map((b, i) => b * (i % 2 ? gap : bead)))
      }
      stroke(ctx, since > 0.14 ? ink.deep : ink.color, 2.2 * size, cool * 0.75 * k.power)
      stroke(ctx, ink.hot, 0.9 * size, cool * k.power)
      ctx.setLineDash([])
      stroke(ctx, ink.core, 1.35 * size, hot * 1.5)
    }
    if (!k.reach) return
    const main = k.channels[k.channels.length - 1]!.pts
    light(ctx, ink, main[0]!, main[1]!, 9, flash * 0.6)
    if (dark) light(ctx, ink, k.x, k.y, k.reach * 1.1, flash * 0.16)
    // The flash shines on the outline around it
    const { r, g, b } = ink.rgb.hot
    const grad = ctx.createRadialGradient(k.x, k.y, 0, k.x, k.y, k.reach)
    grad.addColorStop(0, `rgba(${r | 0},${g | 0},${b | 0},1)`)
    grad.addColorStop(1, `rgba(${r | 0},${g | 0},${b | 0},0)`)
    outline(ctx, k.g)
    ctx.strokeStyle = grad
    ctx.globalAlpha = clamp01(flash * 0.7 + cool * 0.2)
    ctx.lineWidth = 1.3
    ctx.stroke()
  }

  function drawEdge(ctx: CanvasRenderingContext2D, e: Edge) {
    const u = e.age / e.life
    if (u < 0 || u > 1) return
    const a = e.power * (e.steps ? STUTTER[Math.floor(e.age / 0.032) % STUTTER.length]! * (1 - u) : (1 - u) ** 2.4)
    outline(ctx, e.g, e.shake ? shakeAt(e.age, e.shake) : 0)
    stroke(ctx, e.ink.color, 5, a * 0.28)
    stroke(ctx, u < 0.3 ? e.ink.core : e.ink.hot, 1.2, a * 0.9)
  }

  function drawSpark(ctx: CanvasRenderingContext2D, s: Spark, dt: number) {
    s.age += dt
    if (s.age < 0) return
    const drag = Math.exp(-2.9 * dt)
    s.vx *= drag
    s.vy = s.vy * drag + 430 * s.gravity * dt
    s.x += s.vx * dt
    s.y += s.vy * dt
    const follow = 1 - Math.exp(-dt / 0.034)
    s.tx += (s.x - s.tx) * follow
    s.ty += (s.y - s.ty) * follow
    const u = s.age / s.life
    if (u >= 1) {
      // Some sparks burst into a small star at the end
      if (s.splits) {
        for (let i = 0; i < 4; i++) {
          const a = rand(0, Math.PI * 2)
          spark(s.ink, s.x, s.y, s.vx * 0.4 + Math.cos(a) * rand(50, 110), s.vy * 0.4 + Math.sin(a) * rand(50, 110), rand(0.1, 0.2), s.width * 0.55, 0.5, false)
        }
      }
      return
    }
    const { ink } = s
    const a = Math.min(1, (1 - u) * 2.2) * (u > 0.5 && Math.random() < 0.2 ? 0.45 : 1)
    ctx.beginPath()
    ctx.moveTo(s.tx, s.ty)
    ctx.lineTo(s.x, s.y)
    stroke(ctx, u < 0.55 ? ink.color : ink.deep, s.width * 2, a * 0.22)
    stroke(ctx, u < 0.3 ? ink.core : u < 0.7 ? ink.hot : ink.color, s.width * (1 - u * 0.55), a)
    light(ctx, ink, s.x, s.y, s.width * 2.6, a * 0.45)
  }

  function drawCharge(ctx: CanvasRenderingContext2D, c: Held, dt: number) {
    const { g, ink, level: l } = c
    const flicker = 0.8 + 0.2 * Math.sin(clock * 47) * Math.sin(clock * 31) + (Math.random() < 0.12 * l ? 0.35 : 0)
    outline(ctx, g)
    stroke(ctx, ink.color, 4 + 3 * l, (0.08 + 0.17 * l) * flicker)
    stroke(ctx, ink.hot, 2 + 1.2 * l, (0.1 + 0.4 * l) * flicker)
    stroke(ctx, l > 0.75 ? ink.core : ink.hot, 1.2, (0.35 + 0.65 * l) * flicker)
    carryStrikes += dt * (8 + 42 * l * l) * share
    while (carryStrikes >= 1) {
      carryStrikes--
      const out: Channel[] = []
      const tree = l > 0.45 && Math.random() < 0.3 * l
      if (tree) {
        edgeAt(g, rand(0, g.perimeter), p)
        grow(out, g, p.x, p.y, Math.atan2(p.ny, p.nx) + rand(-0.5, 0.5), rand(14, 22 + 26 * l), 1, 0, 1)
      }
      else {
        const dir = Math.random() < 0.5 ? -1 : 1
        leap(out, g, rand(0, g.perimeter), dir * Math.min(g.perimeter * 0.3, rand(16, 28 + 60 * l)), rand(2, 5 + 13 * l), 2 + 4 * l, 0.4 + 1.8 * l)
      }
      strike(g, ink, out, 0.6 + 0.4 * l, 0, rand(0.025, 0.05), Math.random() < l * 0.6 ? 1 : 0, 26 + 40 * l)
    }
    carrySparks += dt * 95 * l * l * share
    while (carrySparks >= 1) {
      carrySparks--
      shed(g, ink, rand(0, g.perimeter), 130 + 260 * l, 0.25 + 0.25 * l, 30)
    }
  }

  /** The line grows calmly; only its two tips feel around for the next step */
  function drawLine(ctx: CanvasRenderingContext2D, c: Held) {
    const { g, ink } = c
    const top = g.w / 2 - g.radius
    const half = (c.level * g.perimeter) / 2
    const steps = Math.max(2, Math.ceil(half / 3))
    ctx.beginPath()
    for (let i = -steps; i <= steps; i++) {
      edgeAt(g, top + (half * i) / steps, p)
      if (i === -steps) ctx.moveTo(p.x, p.y)
      else ctx.lineTo(p.x, p.y)
    }
    stroke(ctx, ink.color, 6, 0.2)
    stroke(ctx, ink.color, 2.8, 0.5)
    stroke(ctx, ink.core, 1.2, 1)
    if (c.level >= 1) return
    for (let side = -1; side <= 1; side += 2) {
      edgeAt(g, top + half * side, p)
      light(ctx, ink, p.x, p.y, 12, 0.9)
      if (c.reduced) continue
      const heading = Math.atan2(p.nx * side, -p.ny * side)
      ctx.beginPath()
      for (let i = 0; i < 2; i++) {
        const lean = rand(-0.9, 0.9)
        const len = rand(3, 8)
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x + Math.cos(heading + lean) * len * 0.5, p.y + Math.sin(heading + lean) * len * 0.5)
        ctx.lineTo(p.x + Math.cos(heading + lean * 0.4) * len, p.y + Math.sin(heading + lean * 0.4) * len)
      }
      stroke(ctx, ink.hot, 0.8, 0.8)
    }
  }

  function frame(ctx: CanvasRenderingContext2D, dt: number, charge: Held | undefined, line: Held | undefined, lighter: boolean) {
    const ink = charge?.ink ?? line?.ink ?? strikes[0]?.ink ?? edges[0]?.ink ?? sparks[0]?.ink
    if (!ink) return false
    clock += dt
    share = lighter ? 0.65 : 1
    for (const e of edges) {
      e.age += dt
      drawEdge(ctx, e)
    }
    if (charge) drawCharge(ctx, charge, dt)
    if (line) drawLine(ctx, line)
    for (const k of strikes) {
      k.age += dt
      if (k.age >= 0 && k.age < k.end) drawStrike(ctx, k)
    }
    // Sparks born while drawing wait for the next frame
    const count = sparks.length
    for (let i = 0; i < count; i++) drawSpark(ctx, sparks[i]!, dt)
    bloom.apply(ctx, dt, ink.dark, ink.dark ? 0.5 : 0.45, 0.09, lighter)
    edges = edges.filter(e => e.age < e.life)
    strikes = strikes.filter(k => k.age < k.end)
    sparks = sparks.filter(s => s.age < s.life)
    return edges.length + strikes.length + sparks.length > 0
  }

  function clear() {
    strikes = []
    sparks = []
    edges = []
    carryStrikes = carrySparks = 0
    bloom.clear()
  }

  return { spawn, frame, clear }
}

/**
 * Real lightning in miniature: a dim leader forks its way out, the return stroke flashes white,
 * strikes again and cools into beads while burning sparks fall and split.
 */
export function useReturnStrokeSparks(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<SparksOptions> = {},
) {
  return useOverlay(canvas, target, options, createScene())
}
