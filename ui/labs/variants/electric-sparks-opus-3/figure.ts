import { rand } from './overlay'

/** Branches as a flat list of short segments, sorted by `dist` */
export interface Figure {
  count: number
  x0: Float32Array
  y0: Float32Array
  x1: Float32Array
  y1: Float32Array
  /** Distance to the root along the branch, stretched for short branches so all are complete together */
  dist: Float32Array
  /** 0 is a hair, 3 a trunk */
  weight: Uint8Array
  /** Moment (0–1) in the decay at which the segment goes out */
  fate: Float32Array
  /** Longest distance to a root */
  depth: number
}

export interface Root {
  x: number
  y: number
  angle: number
  /** How far this branch may grow, in px */
  reach: number
}

const MAX_SEGMENTS = 5200
const STEP = 2.1
const CELL = 2.6

// Scratch space shared by all figures; growing is synchronous
let grid = new Uint32Array(0)
let stamp = 0
const parent = new Int32Array(MAX_SEGMENTS)
const flow = new Uint16Array(MAX_SEGMENTS)
const ends = new Float32Array(MAX_SEGMENTS)

interface Tip {
  x: number
  y: number
  angle: number
  heading: number
  reach: number
  dist: number
  /** Stretch of the distances */
  k: number
  from: number
  cell: number
  /** Steps until it may fork again */
  rest: number
}

/** Grows branches from all roots at once; they fork, keep out of each other's way and stay in the box */
export function growFigure(roots: Root[], width: number, height: number, fork = 0.26): Figure {
  const cols = Math.ceil(width / CELL) + 1
  const rows = Math.ceil(height / CELL) + 1
  if (grid.length < cols * rows) {
    grid = new Uint32Array(cols * rows)
    stamp = 0
  }
  stamp++
  const x0: number[] = []
  const y0: number[] = []
  const x1: number[] = []
  const y1: number[] = []
  const dist: number[] = []
  const longest = roots.reduce((max, r) => Math.max(max, r.reach), 1)
  let tips: Tip[] = roots.map(r => ({ x: r.x, y: r.y, angle: r.angle, heading: r.angle, reach: r.reach, dist: 0, k: Math.min(3, (longest / r.reach) ** 0.75), from: -1, cell: -1, rest: 1 }))
  let depth = 0
  while (tips.length && x0.length < MAX_SEGMENTS - 2) {
    const next: Tip[] = []
    for (const t of tips) {
      if (x0.length >= MAX_SEGMENTS - 2) break
      t.angle += (t.heading - t.angle) * 0.2 + rand(-0.36, 0.36)
      const x = t.x + Math.cos(t.angle) * STEP
      const y = t.y + Math.sin(t.angle) * STEP
      if (x < 6 || y < 6 || x > width - 6 || y > height - 6) continue
      const cell = Math.floor(y / CELL) * cols + Math.floor(x / CELL)
      if (cell !== t.cell && grid[cell] === stamp) continue
      grid[cell] = stamp
      const i = x0.length
      x0.push(t.x)
      y0.push(t.y)
      x1.push(x)
      y1.push(y)
      dist.push(t.dist * t.k)
      parent[i] = t.from
      t.x = x
      t.y = y
      t.dist += STEP
      t.from = i
      t.cell = cell
      t.rest--
      depth = Math.max(depth, t.dist * t.k)
      if (t.dist >= t.reach) continue
      next.push(t)
      if (t.rest <= 0 && Math.random() < fork) {
        // The side branch turns off further than the main one gives way
        const dir = Math.random() < 0.5 ? -1 : 1
        const turn = rand(0.55, 1)
        t.rest = 2
        next.push({ ...t, angle: t.angle + dir * turn, heading: t.heading + dir * turn * 0.8, reach: t.dist + (t.reach - t.dist) * rand(0.3, 0.9), rest: 2 })
        t.angle -= dir * 0.18
        t.heading -= dir * 0.1
      }
    }
    tips = next
  }

  const count = x0.length
  // Every segment carries the current of all the tips behind it
  flow.fill(0, 0, count)
  for (let i = count - 1; i >= 0; i--) {
    flow[i] = Math.max(1, flow[i]!)
    if (parent[i]! >= 0) flow[parent[i]!]! += flow[i]!
  }
  // Tips go out before what carries them, with a gap here and there
  for (let i = 0; i < count; i++) {
    const from = parent[i]!
    ends[i] = Math.max(0.02, Math.min(1, from < 0 ? rand(0.75, 1) : ends[from]! + rand(-0.085, 0.035)))
  }
  const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => dist[a]! - dist[b]!)
  const pick = (from: ArrayLike<number>) => Float32Array.from(order, i => from[i]!)
  return {
    count, depth,
    x0: pick(x0), y0: pick(y0), x1: pick(x1), y1: pick(y1), dist: pick(dist), fate: pick(ends),
    weight: Uint8Array.from(order, (i) => {
      const f = flow[i]!
      return f > 11 ? 3 : f > 4 ? 2 : f > 1 ? 1 : 0
    }),
  }
}
