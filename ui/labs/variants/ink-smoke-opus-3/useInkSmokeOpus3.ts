import type { MaybeRefOrGetter, Ref } from 'vue'
import { current, Line, noise, swirlAt, type Whirl } from './float'
import { clamp, distance, edgeAt, mix, nearestEdge, rand, rgba, smooth, TAU, useInkHost, type Burst, type Engine, type InkOptions, type Rgb, type Subject } from './host'

const LIFE = { drop: 3.2, swirl: 3.4, vanish: 3.6 }
const DISSOLVE = 0.95
const FRONT = 10
/** Lines per ring: its crisp outer edge, two that fade the ink inwards, and its inner edge */
const LAYERS = 4
const MAX_LINES = 72
/** Scale of the canvas for the washes; enlarging it softens them */
const WASH = 0.5

type Kind = 'drop' | 'swirl' | 'vanish' | 'drift'

/** A line of a pool, with the moment it was let go */
interface Edge { line: Line, born: number }

/** One set of nested rings */
interface Pool {
  kind: Kind
  s: Subject
  ink: Rgb
  dark: boolean
  x: number
  y: number
  power: number
  seed: number
  age: number
  /** From the outside in */
  edges: Edge[]
  /** Lines let go so far */
  made: number
  /** px of ring thickness laid down so far */
  laid: number
  /** Distance to the far corner, for `vanish` */
  reach: number
  /** 0–1, eases out a drift that has stopped */
  level: number
}

const point = { x: 0, y: 0, nx: 0, ny: 0 }

/** Where in a ring each of its lines sits */
const SPLIT = [0, 0.16, 0.36, 0.62]

/**
 * Suminagashi: rings of ink floating on still water. Every ring is a set of closed lines moved by an
 * incompressible current, so they bend, stretch and thread between each other but never cross.
 */
export function useInkSmokeOpus3(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<InkOptions> = {},
) {
  let pools: Pool[] = []
  const whirls: Whirl[] = []
  const spare: Line[] = []
  let grain: HTMLCanvasElement | undefined
  let wet: HTMLCanvasElement | undefined
  let blur: HTMLCanvasElement | undefined

  function whirl(x: number, y: number, spin: number, core: number, life: number, delay = 0, vx = 0, vy = 0) {
    if (whirls.length < 14) whirls.push({ x, y, spin, core, age: -delay, life, vx, vy })
  }

  function shed(p: Pool): Line {
    const line = spare.pop() ?? new Line()
    line.n = 0
    p.edges.push({ line, born: p.age })
    p.made++
    return line
  }

  /** A new innermost line around the point the ink wells up from */
  function dot(p: Pool, r: number) {
    const line = shed(p)
    line.n = 40
    for (let i = 0; i < 40; i++) {
      const a = i / 40 * TAU
      const q = r * (1 + 0.16 * (noise(Math.cos(a) * 1.3 + p.seed + p.made * 0.23, Math.sin(a) * 1.3) - 0.5))
      line.x[i] = p.x + Math.cos(a) * q
      line.y[i] = p.y + Math.sin(a) * q
    }
  }

  /** A new line just off the outline of the element */
  function rim(p: Pool, lift: number) {
    const line = shed(p)
    const n = Math.min(420, Math.max(60, Math.round(p.s.perimeter / 3)))
    line.n = n
    for (let i = 0; i < n; i++) {
      edgeAt(p.s, i / n * p.s.perimeter, point)
      line.x[i] = point.x + point.nx * lift
      line.y[i] = point.y + point.ny * lift
    }
  }

  /** A ring round the press point, cut off by the outline of the element */
  function slice(p: Pool, r: number) {
    const line = shed(p)
    const { s } = p
    const n = Math.min(400, Math.max(40, Math.round(TAU * r / 3)))
    line.n = n
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU
      const cx = Math.cos(a)
      const cy = Math.sin(a)
      let q = r
      if (distance(s, p.x + cx * r, p.y + cy * r) > 0) {
        let lo = 0
        let hi = r
        for (let k = 0; k < 11; k++) {
          const m = (lo + hi) / 2
          if (distance(s, p.x + cx * m, p.y + cy * m) > 0) hi = m
          else lo = m
        }
        q = lo
      }
      line.x[i] = p.x + cx * q
      line.y[i] = p.y + cy * q
    }
  }

  /** Lays down lines until `goal` px of rings are out. Rings differ in width, as drops from a brush do. */
  function lay(p: Pool, goal: number, ring: number, place: (at: number) => void) {
    while (p.laid < goal && p.edges.length < MAX_LINES) {
      place(p.laid)
      const k = p.made % LAYERS
      const width = ring * (0.35 + 1.3 * noise(Math.floor((p.made - 1) / LAYERS) * 3.7 + p.seed, 5))
      const next = k === 0 ? 1 - SPLIT[3]! : SPLIT[k]! - SPLIT[k - 1]!
      p.laid += width * next
    }
  }

  function feed(p: Pool) {
    const { s, age } = p
    if (p.kind === 'drop') {
      if (age < 1) lay(p, 74 * smooth(-0.35, 1, age), 10.5, () => dot(p, 1.4))
      else if (p.made % LAYERS) dot(p, 1.4)
    }
    else if (p.kind === 'swirl') {
      if (age < 1.15) lay(p, 46 * smooth(-0.3, 1.15, age), 9.5, () => rim(p, 0.6))
      else if (p.made % LAYERS) rim(p, 0.6)
    }
    else if (p.kind === 'drift') {
      if (s.drift > 0) lay(p, age * (5 + 9 * s.drift), 15, () => rim(p, 0.6))
    }
    else if (s.veil && s.veil.dir > 0) {
      lay(p, s.veil.p * (p.reach + FRONT) - FRONT, 19, at => slice(p, Math.max(1.4, at)))
    }
  }

  function carry(p: Pool, dt: number, time: number) {
    const { kind, age, s } = p
    // Ink welling up at one point pushes everything around it outwards
    let q = 0
    if (kind === 'drop' && age < 1) q = 9200 * (0.45 + 0.55 * p.power) * (1 - smooth(0.3, 1, age)) * smooth(-0.1, 0.12, age)
    const solid = kind === 'swirl' || kind === 'drift' ? s : undefined
    const late = smooth(0.25, 1.3, age)
    const stir = kind === 'drop' ? 5 + 26 * late : kind === 'vanish' ? 40 : kind === 'swirl' ? 12 + 22 * late : 11
    const fine = kind === 'drop' ? 12 * late : kind === 'vanish' ? 14 : kind === 'swirl' ? 10 * late : 0
    const out = kind === 'swirl' ? 42 * (0.5 + 0.5 * p.power) * (1 - smooth(0.7, 1.5, age)) : 5 + 9 * s.drift
    const rise = kind === 'swirl' ? 26 * late : kind === 'vanish' ? 22 : 0
    for (const e of p.edges) {
      const { line } = e
      const { x, y } = line
      const free = kind === 'vanish' ? smooth(0, 0.8, age - e.born) : 1
      for (let i = 0; i < line.n; i++) {
        const px = x[i]!
        const py = y[i]!
        current(px, py, time, stir * free, fine * free, whirls, solid)
        let vx = swirlAt.x
        let vy = swirlAt.y - rise * free
        if (q) {
          const dx = px - p.x
          const dy = py - p.y
          const k = q / (TAU * (dx * dx + dy * dy + 6))
          vx += dx * k
          vy += dy * k
        }
        if (solid) {
          const d = distance(solid, px, py)
          const gx = distance(solid, px + 0.5, py) - distance(solid, px - 0.5, py)
          const gy = distance(solid, px, py + 0.5) - distance(solid, px, py - 0.5)
          // The film pushed off the outline spreads over an ever longer ring, so it slows down
          const reach = out * solid.perimeter / (solid.perimeter + TAU * Math.max(0, d))
          let swell = reach
          let round = 0
          if (kind === 'swirl') {
            const near = noise(Math.atan2(py - solid.y - solid.h / 2, px - solid.x - solid.w / 2) * 1.1 + p.seed, age * 0.9)
            swell *= 0.45 + 1.1 * near
            round = 78 * Math.exp(-Math.max(0, d) / 30) * (1 - smooth(0.9, 2.2, age))
          }
          else swell *= 0.5 + near2(px, py, time)
          vx += gx * swell - gy * round
          vy += gy * swell + gx * round
          const into = vx * gx + vy * gy
          if (d < 1 && into < 0) {
            vx -= gx * into
            vy -= gy * into
          }
        }
        x[i] = px + vx * dt
        y[i] = py + vy * dt
      }
      line.resample()
    }
  }

  const near2 = (x: number, y: number, t: number) => noise(x * 0.012 + 4, y * 0.012 + t * 0.12)

  /** Ink is never quite even on water: a soft mottle, cut out of the finished rings */
  function mottle() {
    if (grain) return grain
    grain = document.createElement('canvas')
    grain.width = grain.height = 160
    const g = grain.getContext('2d')!
    const img = g.createImageData(160, 160)
    for (let y = 0; y < 160; y++) {
      for (let x = 0; x < 160; x++) {
        const v = 0.65 * noise(x * 0.05, y * 0.05) + 0.35 * noise(x * 0.13 + 7, y * 0.13)
        img.data[(y * 160 + x) * 4 + 3] = 255 * smooth(0.32, 0.72, v)
      }
    }
    g.putImageData(img, 0, 0)
    return grain
  }

  const fadeOf = (p: Pool, e: Edge) => p.kind === 'drift'
    ? smooth(0, 0.8, p.age - e.born) * (1 - smooth(2.2, 5.4, p.age - e.born)) * p.level
    : 1

  const strength = (p: Pool, i: number) => {
    const life = p.kind === 'drift' ? 0 : LIFE[p.kind]
    const all = life ? 1 - smooth(life * 0.42, life, p.age) : 1
    return all * fadeOf(p, p.edges[i]!) * (0.35 + 0.95 * noise((p.made - p.edges.length + i) * 1.9 + p.seed, 2))
  }

  /** Rings start at every fourth line; the pool that eats an element grows outwards, so its last ring may still be open */
  const rings = (p: Pool, draw: (i: number, a: number) => void) => {
    const first = p.made - p.edges.length
    for (let i = (LAYERS - first % LAYERS) % LAYERS; i < p.edges.length; i += LAYERS) {
      const a = strength(p, i)
      if (a > 0.01) draw(i, a)
    }
  }

  function band(ctx: CanvasRenderingContext2D, p: Pool, i: number, k: number) {
    const inner = p.edges[i + k]
    if (!inner && p.kind === 'vanish') return
    ctx.beginPath()
    p.edges[i]!.line.trace(ctx)
    if (inner) inner.line.trace(ctx)
    ctx.fill('evenodd')
  }

  /** Nested fills, dense at the outer edge where the water pushes the ink together. Drawn small, they come out as a soft wash. */
  function soak(ctx: CanvasRenderingContext2D, p: Pool) {
    const wash = p.dark ? mix(p.ink, { r: 0, g: 0, b: 0 }, 0.08) : p.ink
    const depth = p.dark ? [0.55, 0.34, 0.2] : [0.62, 0.36, 0.2]
    rings(p, (i, a) => {
      for (let k = 1; k < LAYERS; k++) {
        ctx.fillStyle = rgba(wash, a * depth[k - 1]!)
        band(ctx, p, i, k)
      }
    })
  }

  /** The sharp side of each ring */
  function etch(ctx: CanvasRenderingContext2D, p: Pool) {
    rings(p, (i, a) => {
      ctx.fillStyle = rgba(p.ink, a * 0.3)
      band(ctx, p, i, 1)
      ctx.beginPath()
      p.edges[i]!.line.trace(ctx)
      ctx.strokeStyle = rgba(p.ink, a * 0.5)
      ctx.lineWidth = 0.7
      ctx.stroke()
    })
  }

  /** Leaves the element itself dry */
  function around(ctx: CanvasRenderingContext2D, s: Subject, w: number, h: number) {
    ctx.beginPath()
    ctx.rect(0, 0, w, h)
    ctx.roundRect(s.x, s.y, s.w, s.h, s.r)
    ctx.clip('evenodd')
  }

  const engine: Engine = {
    dissolve: DISSOLVE,

    mask(v) {
      const reach = Math.max(Math.hypot(v.x, v.y), Math.hypot(v.w - v.x, v.y), Math.hypot(v.x, v.h - v.y), Math.hypot(v.w - v.x, v.h - v.y))
      const r = v.p * (reach + FRONT)
      return `radial-gradient(circle at ${v.x.toFixed(1)}px ${v.y.toFixed(1)}px,transparent ${(r - FRONT).toFixed(1)}px,#000 ${r.toFixed(1)}px)`
    },

    begin(s, b: Burst) {
      const reach = Math.max(...[[s.x, s.y], [s.x + s.w, s.y], [s.x, s.y + s.h], [s.x + s.w, s.y + s.h]].map(([x, y]) => Math.hypot(x! - b.x, y! - b.y)))
      if (pools.filter(p => p.kind !== 'drift').length > 1) retire(pools.find(p => p.kind !== 'drift')!)
      pools.push({ kind: b.preset, s, ink: s.ink, dark: s.dark, x: b.x, y: b.y, power: b.power, seed: b.seed, age: 0, edges: [], made: 0, laid: 0, reach, level: 1 })
      const turn = Math.sin(b.seed) > 0 ? 1 : -1
      if (b.preset === 'drop') {
        // As if someone breathed on the water: a few whirls drag the rings into marbling
        for (let i = 0; i < 5; i++) {
          const a = b.seed + i * TAU / 5 + rand(-0.4, 0.4)
          whirl(b.x + Math.cos(a) * 42, b.y + Math.sin(a) * 36, (i % 2 ? 1 : -1) * turn * rand(1100, 1900), rand(13, 20), 2.4, 0.4 + i * 0.1)
        }
      }
      else if (b.preset === 'swirl') {
        const from = nearestEdge(s, b.x, b.y)
        for (let i = 0; i < 4; i++) {
          edgeAt(s, from + i * s.perimeter / 4, point)
          whirl(point.x + point.nx * 30, point.y + point.ny * 30, rand(1300, 2100), rand(13, 18), 2.4, 0.45 + i * 0.12, point.nx * 8, point.ny * 8 - 16)
        }
      }
      else {
        const n = clamp(Math.round(s.w * s.h / 5200), 3, 7)
        for (let i = 0; i < n; i++) {
          whirl(s.x + (i + 0.5) / n * s.w, s.y + s.h * (0.3 + 0.45 * ((i * 0.62 + b.seed) % 1)), (i % 2 ? 1 : -1) * rand(2600, 4200), rand(20, 30), 2.6, 0.35 + 0.08 * i, rand(-8, 8), -22)
        }
      }
    },

    draw(f, subjects) {
      for (const s of subjects) {
        if (!s.reduced && s.drift && !pools.some(p => p.kind === 'drift' && p.s === s)) {
          pools.push({ kind: 'drift', s, ink: s.ink, dark: s.dark, x: 0, y: 0, power: 1, seed: rand(0, 100), age: 0, edges: [], made: 0, laid: 0, reach: 0, level: 0 })
        }
      }
      if (!pools.length) return false
      for (let i = whirls.length - 1; i >= 0; i--) {
        const w = whirls[i]!
        w.age += f.dt
        if (w.age < 0) continue
        w.x += w.vx * f.dt
        w.y += w.vy * f.dt
        if (w.age > w.life) whirls.splice(i, 1)
      }
      const { ctx } = f
      ctx.lineJoin = 'round'
      for (const p of pools) {
        p.age += f.dt
        p.ink = p.s.ink
        p.dark = p.s.dark
        if (p.kind === 'drift') p.level = clamp((0.3 + 0.7 * p.s.drift) * Math.min(1, p.s.drift * 6))
        carry(p, f.dt, f.time)
        feed(p)
        while (p.kind === 'drift' && p.edges.length && p.age - p.edges[0]!.born > 5.6) spare.push(p.edges.shift()!.line)
      }
      wet ??= document.createElement('canvas')
      blur ??= document.createElement('canvas')
      const ww = Math.ceil(f.w * WASH)
      const wh = Math.ceil(f.h * WASH)
      if (wet.width !== ww || wet.height !== wh) {
        wet.width = blur.width = ww
        wet.height = blur.height = wh
      }
      const wc = wet.getContext('2d')!
      wc.setTransform(1, 0, 0, 1, 0, 0)
      wc.clearRect(0, 0, ww, wh)
      wc.setTransform(WASH, 0, 0, WASH, 0, 0)
      for (const p of pools) {
        for (const [c, draw] of [[wc, soak], [ctx, etch]] as const) {
          c.save()
          if (p.kind === 'swirl' || p.kind === 'drift') around(c, p.s, f.w, f.h)
          draw(c, p)
          c.restore()
        }
      }
      // Four copies half a pixel apart, averaged, hide the pixels of the small canvas
      const bc = blur.getContext('2d')!
      bc.globalAlpha = 1
      bc.clearRect(0, 0, ww, wh)
      bc.globalCompositeOperation = 'lighter'
      bc.globalAlpha = 0.25
      for (const [dx, dy] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]] as const) bc.drawImage(wet, dx, dy)
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(blur, 0, 0, ww / WASH, wh / WASH)
      // The film breaks up in patches as it ages, and never reaches the canvas edge
      const oldest = pools.reduce((m, p) => p.kind === 'drift' ? m : Math.max(m, p.age / LIFE[p.kind]), 0)
      ctx.globalCompositeOperation = 'destination-out'
      ctx.globalAlpha = 0.3 + 0.55 * smooth(0.35, 0.95, oldest)
      ctx.drawImage(mottle(), 0, 0, Math.max(f.w, f.h), Math.max(f.w, f.h))
      ctx.globalAlpha = 1
      const rim = 24
      for (const [x0, y0, x1, y1] of [[0, 0, rim, 0], [f.w, 0, f.w - rim, 0], [0, 0, 0, rim], [0, f.h, 0, f.h - rim]] as const) {
        const g = ctx.createLinearGradient(x0, y0, x1, y1)
        g.addColorStop(0, '#000')
        g.addColorStop(1, 'transparent')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, f.w, f.h)
      }
      ctx.globalCompositeOperation = 'source-over'
      for (const p of pools) if (p.kind === 'drift' ? !p.s.drift : p.age > LIFE[p.kind]) retire(p)
      return pools.length > 0
    },

    clear() {
      pools = []
      whirls.length = 0
      spare.length = 0
      wet = blur = grain = undefined
    },
  }

  function retire(p: Pool) {
    for (const e of p.edges) if (spare.length < MAX_LINES) spare.push(e.line)
    pools = pools.filter(o => o !== p)
  }

  return useInkHost(canvas, target, options, engine)
}
