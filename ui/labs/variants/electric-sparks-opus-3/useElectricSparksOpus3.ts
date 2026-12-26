import type { MaybeRefOrGetter, Ref } from 'vue'
import { createBloom } from './bloom'
import { growFigure, type Figure, type Root } from './figure'
import { clamp01, edgeAt, JOLT, light, outline, rand, shakeAt, useOverlay, type EdgePoint, type Geometry, type Held, type Ink, type Scene, type Shot, type SparksOptions } from './overlay'

/** A figure that grows, flashes when it is complete, carries a few currents and crumbles */
interface Bloom {
  figure: Figure
  ink: Ink
  age: number
  /** Seconds to grow to full size */
  grow: number
  /** Seconds between full size and the start of the decay */
  hold: number
  decay: number
  /** Moments at which a current leaves the roots */
  surges: number[]
  power: number
  shake: number
  /** Chance that a segment that goes out leaves a glint */
  glints: number
}

/** The figure round the whole outline that a held charge pushes out */
interface Corona {
  figure: Figure
  el: HTMLElement
  key: string
  surges: number[]
  wait: number
}

interface Glint {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
  phase: number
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

const MAX_GLINTS = 120
const MAX_BLOOMS = 8
const SURGE_SPEED = 520
const SURGE_WIDTH = 13
const WIDTHS = [0.5, 0.75, 1.15, 1.75]
const LEVELS = [0.6, 0.78, 0.95, 1]
// On/off levels of a failing contact, one per 32 ms
const STUTTER = [1, 0.25, 0.8, 0.4, 1, 0.15, 0.65, 0.3, 0.5, 0.1, 0.3]

function createScene(): Scene {
  let blooms: Bloom[] = []
  let glints: Glint[] = []
  let edges: Edge[] = []
  let corona: Corona | undefined
  const haze = createBloom()
  const p: EdgePoint = { x: 0, y: 0, nx: 0, ny: 0 }
  let carry = 0
  let clock = 0

  function root(g: Geometry, s: number, reach: number, spread = 0.35): Root {
    edgeAt(g, s, p)
    return { x: p.x, y: p.y, angle: Math.atan2(p.ny, p.nx) + rand(-spread, spread), reach }
  }

  /** Roots all round the outline, each with its own length */
  function ring(g: Geometry, gap: number, reach: number) {
    const n = Math.max(6, Math.round(g.perimeter / gap))
    return Array.from({ length: n }, (_, i) => root(g, (i + rand(-0.35, 0.35)) * g.perimeter / n, reach * rand(0.3, 1) ** 1.3))
  }

  function add(g: Geometry, ink: Ink, roots: Root[], o: Partial<Bloom> & { fork?: number, delay?: number }) {
    const figure = growFigure(roots, g.cw, g.ch, o.fork)
    if (!figure.count) return
    if (blooms.length >= MAX_BLOOMS) blooms.shift()
    blooms.push({ figure, ink, age: -(o.delay ?? 0), grow: 0.13, hold: 0.1, decay: 0.5, surges: [], power: 1, shake: 0, glints: 0.03, ...o })
  }

  function glint(ink: Ink, x: number, y: number, vx: number, vy: number, life: number, size: number, delay = 0) {
    if (glints.length < MAX_GLINTS) glints.push({ x, y, vx, vy, age: -delay, life, size, phase: rand(0, 6), ink })
  }

  function spawn({ preset, g, ink, intensity, x, y, s }: Shot) {
    const per = g.perimeter
    if (preset === 'tick') {
      const n = Math.max(3, Math.round(5 * intensity))
      const roots = Array.from({ length: n }, (_, i) => ({ x, y, angle: -Math.PI / 2 + (i - (n - 1) / 2) * (2.5 / n) + rand(-0.15, 0.15), reach: rand(13, 25) }))
      add(g, ink, roots, { grow: 0.05, hold: 0.03, decay: 0.24, surges: [0.05], glints: 0.05, fork: 0.32 })
      return
    }
    if (preset === 'zap') {
      const at = s ?? rand(0, per)
      add(g, ink, [root(g, at, rand(18, 28)), root(g, at + rand(4, 9), rand(10, 18)), root(g, at - rand(4, 9), rand(8, 16))], { grow: 0.06, hold: 0.03, decay: 0.24, surges: [0.06], glints: 0.02, fork: 0.32 })
      edges.push({ g, ink, age: 0, life: 0.16, power: 0.3, steps: false, shake: 0 })
      return
    }
    if (preset === 'fizzle') {
      edges.push({ g, ink, age: 0, life: 0.45, power: 0.7, steps: true, shake: 0 })
      add(g, ink, ring(g, 26, 13), { grow: 0.05, hold: 0, decay: 0.42, power: 0.6, glints: 0.1 * intensity })
      return
    }
    if (preset === 'jolt') {
      edges.push({ g, ink, age: 0, life: JOLT * 0.8, power: 1, steps: true, shake: 6 })
      for (let i = 0; i < 3; i++) {
        add(g, ink, ring(g, 34, 26 * Math.sqrt(intensity)), { grow: 0.045, hold: 0.02, decay: 0.2, delay: i * 0.085, shake: i ? 0 : 6, glints: 0.05 })
      }
      return
    }
    if (preset === 'trace') {
      const roots = ring(g, 9, 34 * Math.sqrt(Math.max(0.3, intensity)))
      add(g, ink, roots, { grow: 0.13, hold: 0.12, decay: 0.55, surges: [0.13, 0.27], glints: 0.022 })
      edges.push({ g, ink, age: 0, life: 0.6, power: 1, steps: false, shake: 0 })
      return
    }

    // Tallest under the press, shorter further along the outline
    const size = Math.max(0.75, Math.min(1, per / 260))
    const reach = 62 * size * (0.7 + 0.3 * intensity)
    const wide = Math.min(per * 0.42, 150)
    const n = Math.max(9, Math.round(wide / 7.5 * (0.6 + 0.4 * intensity)))
    const roots: Root[] = []
    for (let i = 0; i < n; i++) {
      const u = (i + rand(0.1, 0.9)) / n * 2 - 1
      const at = s === undefined ? rand(0, per) : s + u * Math.abs(u) ** 0.3 * wide / 2
      const tall = s === undefined ? rand(0.25, 1) : Math.exp(-u * u * 2.4) * rand(0.45, 1.1)
      roots.push(root(g, at, Math.max(8, reach * tall), 0.45))
    }
    add(g, ink, roots, { grow: 0.15, hold: 0.13, decay: 0.6, surges: [0.15, 0.29], glints: 0.03 })
    edges.push({ g, ink, age: 0, life: 0.55, power: 0.6, steps: false, shake: 0 })
    for (let i = 0; i < Math.round(12 * intensity); i++) {
      const r = roots[i % roots.length]!
      const v = rand(90, 260)
      glint(ink, r.x, r.y, Math.cos(r.angle) * v, Math.sin(r.angle) * v, rand(0.4, 0.8), rand(0.6, 1.2), 0.1 + rand(0, 0.08))
    }
  }

  function stroke(ctx: CanvasRenderingContext2D, style: string, width: number, alpha: number) {
    if (alpha <= 0.01) return
    ctx.strokeStyle = style
    ctx.lineWidth = width
    ctx.globalAlpha = Math.min(1, alpha)
    ctx.stroke()
  }

  /** Path of all segments of one weight between two distances that have not gone out yet */
  function trace(ctx: CanvasRenderingContext2D, f: Figure, weight: number, from: number, to: number, gone: number, dx: number) {
    let any = false
    ctx.beginPath()
    for (let i = 0; i < f.count; i++) {
      const d = f.dist[i]!
      if (d >= to) break
      if (d < from || f.weight[i] !== weight || f.fate[i]! < gone) continue
      ctx.moveTo(f.x0[i]! + dx, f.y0[i]!)
      ctx.lineTo(f.x1[i]! + dx, f.y1[i]!)
      any = true
    }
    return any
  }

  /** Figure out to `front`, with a white-hot band behind the front and in every current */
  function drawFigure(ctx: CanvasRenderingContext2D, f: Figure, ink: Ink, front: number, tip: number, level: number, heat: number, gone: number, surges: number[], dx: number) {
    const { dark } = ink
    for (let w = 0; w < 4; w++) {
      const width = WIDTHS[w]!
      const a = level * LEVELS[w]!
      if (trace(ctx, f, w, 0, front, gone, dx)) {
        // Trunks carry more current than twigs, so they run hotter
        if (w > 1) stroke(ctx, ink.color, width * 2.8, a * 0.22)
        stroke(ctx, w ? ink.color : ink.deep, width * 1.3, a * (dark ? 0.9 : 0.75))
        stroke(ctx, w > 1 ? ink.hot : ink.color, width * 0.85, a * (0.1 + 0.9 * heat))
        stroke(ctx, ink.core, width, a * (heat - 0.35) * 1.5)
      }
      if (tip > 0) {
        if (trace(ctx, f, w, front - 15, front, gone, dx)) stroke(ctx, ink.hot, width * 1.1, tip * level * 0.8)
        if (trace(ctx, f, w, front - 6, front, gone, dx)) stroke(ctx, ink.core, width + 0.2, tip * level)
      }
      for (const at of surges) {
        const fade = clamp01(1.25 - at / (f.depth + SURGE_WIDTH)) * level * (1 - gone)
        if (at < 0 || fade <= 0) continue
        // A short white head with a longer glowing tail
        if (trace(ctx, f, w, at - SURGE_WIDTH * 1.8, Math.min(at, front), gone, dx)) stroke(ctx, ink.hot, width * 1.25, fade * 0.7)
        if (trace(ctx, f, w, at - SURGE_WIDTH * 0.7, Math.min(at, front), gone, dx)) stroke(ctx, ink.core, width + 0.2, fade)
      }
    }
  }

  // Currents under way in the figure being drawn
  const travelling: number[] = []

  function drawBloom(ctx: CanvasRenderingContext2D, b: Bloom, dt: number) {
    const before = b.age
    b.age += dt
    const t = b.age
    if (t < 0) return
    const { figure: f, ink } = b
    const u = clamp01(t / b.grow)
    // Fast out of the root, feeling its way at the end
    const front = f.depth * (1 - (1 - u) ** 1.8) + 0.01
    const since = t - b.grow
    const flash = since < 0 ? 0 : Math.exp(-since / 0.05)
    const start = b.grow + b.hold
    const goneAt = (time: number) => clamp01((time - start) / b.decay)
    const gone = goneAt(t)
    travelling.length = 0
    for (const at of b.surges) if (t > at) travelling.push((t - at) * SURGE_SPEED * Math.max(0.6, f.depth / 60))
    const cooled = clamp01((t - b.grow) / (b.hold + b.decay))
    const level = b.power * (1 - gone * 0.55)
    const flicker = u < 1 ? 1 : 0.9 + 0.1 * Math.sin(t * 95)
    drawFigure(ctx, f, ink, front, u < 1 ? 1 : 0, level * flicker, clamp01(0.45 * (1 - cooled) ** 1.5 + flash), gone, travelling, b.shake ? shakeAt(t, b.shake) : 0)
    if (gone <= 0) return
    // Some of what goes out breaks off as a glint
    const last = goneAt(Math.max(start, before))
    for (let i = 0; i < f.count; i++) {
      if (f.fate[i]! >= last && f.fate[i]! < gone && Math.random() < b.glints) {
        glint(ink, f.x1[i]!, f.y1[i]!, rand(-14, 14), rand(-16, 10), rand(0.3, 0.7), rand(0.5, 1))
      }
    }
  }

  function drawCorona(ctx: CanvasRenderingContext2D, c: Held, dt: number) {
    const { g, ink, level: l } = c
    const key = `${Math.round(g.w)}x${Math.round(g.h)}`
    if (!corona || corona.el !== c.el || corona.key !== key) {
      corona = { figure: growFigure(ring(g, 7.5, 58), g.cw, g.ch, 0.27), el: c.el, key, surges: [], wait: 0 }
    }
    const f = corona.figure
    const flicker = 0.9 + 0.1 * Math.sin(clock * 41) * Math.sin(clock * 29)
    outline(ctx, g)
    stroke(ctx, ink.color, 4 + 2 * l, (0.1 + 0.18 * l) * flicker)
    stroke(ctx, l > 0.7 ? ink.core : ink.hot, 1.2, (0.4 + 0.6 * l) * flicker)
    // The front breathes a little, as if it strains to get further
    const front = f.depth * l ** 1.15 * (0.94 + 0.06 * Math.sin(clock * 19)) + 2
    corona.wait -= dt
    if (corona.wait <= 0) {
      corona.wait = 0.42 - 0.31 * l
      corona.surges.push(0)
    }
    for (let i = 0; i < corona.surges.length; i++) corona.surges[i]! += dt * (90 + 260 * l)
    corona.surges = corona.surges.filter(at => at < front + SURGE_WIDTH)
    drawFigure(ctx, f, ink, front, 0.55 + 0.45 * l, (0.6 + 0.4 * l) * flicker, 0.15 + 0.5 * l, 0, corona.surges, 0)
    // The hottest tips let go of a glint now and then
    carry += dt * 70 * l * l
    while (carry >= 1) {
      carry--
      const i = Math.floor(Math.random() * f.count)
      if (f.dist[i]! > front || f.dist[i]! < front * 0.4) continue
      const x = f.x1[i]!
      const y = f.y1[i]!
      const a = Math.atan2(y - f.y0[i]!, x - f.x0[i]!)
      const v = rand(30, 120) * (0.5 + l)
      glint(ink, x, y, Math.cos(a) * v, Math.sin(a) * v, rand(0.25, 0.6), rand(0.5, 1.1))
    }
  }

  /** Calm progress outline with a fringe of short frost-like branches behind its tips */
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
    stroke(ctx, ink.color, 5, 0.2)
    stroke(ctx, ink.color, 2.6, 0.5)
    stroke(ctx, ink.core, 1.2, 1)
    const gap = 6
    ctx.beginPath()
    for (let side = -1; side <= 1; side += 2) {
      for (let s = gap / 2; s < half; s += gap) {
        edgeAt(g, top + s * side, p)
        // The same length every frame, without keeping a list
        const noise = Math.abs(Math.sin(s * 12.9898 + side * 4.1) * 43758.5453) % 1
        const len = (1.5 + 4.5 * noise) * clamp01((half - s) / 22)
        const tx = -p.ny * side
        const ty = p.nx * side
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x + p.nx * len + tx * len * 0.5, p.y + p.ny * len + ty * len * 0.5)
        ctx.moveTo(p.x + p.nx * len * 0.45 + tx * len * 0.22, p.y + p.ny * len * 0.45 + ty * len * 0.22)
        ctx.lineTo(p.x + p.nx * len * 0.95 - tx * len * 0.25, p.y + p.ny * len * 0.95 - ty * len * 0.25)
      }
    }
    stroke(ctx, ink.hot, 0.6, 0.6)
    if (c.level >= 1) return
    for (let side = -1; side <= 1; side += 2) {
      edgeAt(g, top + half * side, p)
      light(ctx, ink, p.x, p.y, 11, 0.9)
    }
  }

  function drawEdge(ctx: CanvasRenderingContext2D, e: Edge, dt: number) {
    e.age += dt
    const u = e.age / e.life
    if (u > 1) return
    const a = e.power * (e.steps ? STUTTER[Math.floor(e.age / 0.032) % STUTTER.length]! * (1 - u) : (1 - u) ** 1.8 * clamp01(e.age / 0.03))
    outline(ctx, e.g, e.shake ? shakeAt(e.age, e.shake) : 0)
    stroke(ctx, e.ink.color, 5, a * 0.25)
    stroke(ctx, u < 0.35 ? e.ink.core : e.ink.hot, 1.2, a * 0.85)
  }

  function drawGlint(ctx: CanvasRenderingContext2D, s: Glint, dt: number) {
    s.age += dt
    if (s.age < 0 || s.age > s.life) return
    const drag = Math.exp(-4 * dt)
    s.vx *= drag
    s.vy = s.vy * drag + 95 * dt
    s.x += s.vx * dt
    s.y += s.vy * dt
    const u = s.age / s.life
    const twinkle = 0.55 + 0.45 * Math.sin(s.age * 38 + s.phase)
    const a = Math.min(1, (1 - u) * 2) * twinkle
    light(ctx, s.ink, s.x, s.y, s.size * 4.5, a * 0.8)
    ctx.globalAlpha = a
    ctx.fillStyle = u < 0.5 ? s.ink.core : s.ink.hot
    ctx.beginPath()
    ctx.arc(s.x, s.y, s.size * 0.6, 0, Math.PI * 2)
    ctx.fill()
  }

  function frame(ctx: CanvasRenderingContext2D, dt: number, charge: Held | undefined, line: Held | undefined) {
    const ink = charge?.ink ?? line?.ink ?? blooms[0]?.ink ?? edges[0]?.ink ?? glints[0]?.ink
    if (!ink) return false
    clock += dt
    for (const e of edges) drawEdge(ctx, e, dt)
    if (charge) drawCorona(ctx, charge, dt)
    else corona = undefined
    if (line) drawLine(ctx, line)
    for (const b of blooms) drawBloom(ctx, b, dt)
    for (const s of glints) drawGlint(ctx, s, dt)
    haze.apply(ctx, dt, ink.dark, ink.dark ? 0.8 : 0.45, 0.11)
    edges = edges.filter(e => e.age < e.life)
    blooms = blooms.filter(b => b.age < b.grow + b.hold + b.decay)
    glints = glints.filter(s => s.age < s.life)
    return edges.length + blooms.length + glints.length > 0
  }

  function clear() {
    blooms = []
    glints = []
    edges = []
    corona = undefined
    carry = 0
    haze.clear()
  }

  return { spawn, frame, clear }
}

/**
 * Branching figures of light around `target` on a canvas that overlays it with some room to spare.
 * `trigger` fires a preset, `setCharge` holds a continuous charge and `setProgress` draws a calm outline.
 */
export function useElectricSparksOpus3(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<SparksOptions> = {},
) {
  return useOverlay(canvas, target, options, createScene())
}
