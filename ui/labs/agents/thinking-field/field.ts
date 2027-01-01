export type FieldState = 'thinking' | 'searching' | 'connecting' | 'sorting' | 'working' | 'listening' | 'writing' | 'done'

/** A needle's goal, in units where the field's radius is 1. `glow` runs from 0 to 1 */
interface Goal { x: number, y: number, angle: number, length: number, glow: number }
export interface Needle extends Goal {
  /** Its own place: distance, direction, ring from the outside in, and number in that ring of `of` */
  r: number, around: number, ring: number, nth: number, of: number
  seed: number, spin: number
}
export interface Dot { x: number, y: number, size: number }

/** One drawing per scale, not one drawing scaled: small fields have few, thick needles */
interface Design {
  /** Distance and number of needles, from the outside in */
  rings: [number, number][]
  length: number
  thick: number
  dot: number
  /** How far the searching dot wanders */
  roam: number
  /** Needles in the tick, and its scale */
  tick: [number, number]
  /** The inner ring is only there for the tick */
  hideInner?: boolean
}

const SMALL: Design = { rings: [[0.74, 12], [0.2, 3]], length: 0.46, thick: 0.17, dot: 0.18, roam: 0.34, tick: [3, 1.12], hideInner: true }
const COMPACT: Design = { rings: [[0.8, 16], [0.4, 8]], length: 0.34, thick: 0.125, dot: 0.14, roam: 0.46, tick: [6, 1.1] }
const MEDIUM: Design = { rings: [[0.86, 24], [0.58, 16], [0.3, 8]], length: 0.24, thick: 0.07, dot: 0.09, roam: 0.5, tick: [9, 1.1] }
const LARGE: Design = { rings: [[0.9, 40], [0.72, 32], [0.54, 24], [0.36, 16], [0.18, 8]], length: 0.155, thick: 0.034, dot: 0.05, roam: 0.55, tick: [16, 1.1] }

export const designFor = (size: number) => size <= 24 ? SMALL : size <= 44 ? COMPACT : size <= 120 ? MEDIUM : LARGE

const TAU = Math.PI * 2
const near = (d: number, width: number) => Math.exp(-(d * d) / (width * width))
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const ease = (v: number) => {
  const c = Math.min(1, Math.max(0, v))
  return c * c * (3 - 2 * c)
}

export function createNeedles({ rings }: Design): Needle[] {
  const list: Needle[] = []
  rings.forEach(([r, of], ring) => {
    for (let nth = 0; nth < of; nth++) {
      const around = ((nth + (ring % 2 ? 0.5 : 0)) / of) * TAU - Math.PI / 2
      const seed = Math.abs(Math.sin(list.length * 127.1 + 3.7) * 43758.5453) % 1
      list.push({ r, around, ring, nth, of, seed, x: Math.cos(around) * r, y: Math.sin(around) * r, angle: around, length: 0, glow: 0, spin: 0 })
    }
  })
  return list
}

const SHORT = Math.hypot(0.24, 0.24)
const LONG = Math.hypot(0.46, 0.49)

/** Part `k` of a tick made of `count` needles */
function tickPart(k: number, count: number, scale: number): Goal {
  const first = Math.max(1, Math.round((count * SHORT) / (SHORT + LONG)))
  const short = k < first
  const part = short ? (k + 0.5) / first : (k - first + 0.5) / (count - first)
  const [x, y, w, h] = short ? [-0.35, 0.02, 0.24, 0.24] : [-0.11, 0.26, 0.46, -0.49]
  const length = short ? SHORT / first : LONG / (count - first)
  return { x: (x + w * part) * scale, y: (y + h * part) * scale, angle: Math.atan2(h, w), length: length * scale, glow: 1 }
}

/** Where the searching dot is at time `t` */
export const roamAt = (t: number, { roam }: Design) => ({ x: roam * Math.sin(t * 1.5), y: roam * 0.9 * Math.sin(t * 2.05 + 1) })

/** What a needle strives for */
export function aim(n: Needle, state: FieldState, t: number, design: Design, dot: Dot): Goal {
  const { r, around, ring, nth, of, seed } = n
  const x = Math.cos(around) * r
  const y = Math.sin(around) * r
  const full = design.length
  const gap = (TAU * r) / of
  const turn = nth / of
  const hidden = design.hideInner && ring > 0
  const goal = (angle: number, length: number, glow: number): Goal => ({ x, y, angle, length: hidden ? 0 : length, glow })

  switch (state) {
    case 'searching': {
      const dx = dot.x - x, dy = dot.y - y
      const d = Math.hypot(dx, dy)
      const close = near(d, 0.62)
      return goal(Math.atan2(dy, dx), full * (0.5 + 0.5 * close) * (1 - near(d, design.dot * 1.2)), 0.34 + 0.66 * close)
    }
    case 'connecting': {
      // Field lines between two poles that circle the rim
      const px = Math.cos(t * 1.5) * 0.92, py = Math.sin(t * 1.5) * 0.92
      const a = (x - px) ** 2 + (y - py) ** 2 + 0.03
      const b = (x + px) ** 2 + (y + py) ** 2 + 0.03
      const close = Math.max(near(Math.sqrt(a), 0.55), near(Math.sqrt(b), 0.55))
      return goal(Math.atan2((y - py) / a - (y + py) / b, (x - px) / a - (x + px) / b), full * (0.6 + 0.45 * close), 0.32 + 0.68 * close)
    }
    case 'sorting': {
      // Loose needles fall in line one after the other, and let go again
      const at = t % 4.2
      const inLine = ease((at - 0.5 - turn * 1.2) / 0.35)
      const order = inLine * (1 - ease((at - 3.2 - turn * 0.5) / 0.35))
      const loose = around + (seed - 0.5) * 5 + Math.sin(t * 1.4 + seed * 20) * 0.8
      return goal(loose + wrap(around - loose) * order, full * (0.65 + 0.35 * order), 0.38 + 0.5 * order)
    }
    case 'working': {
      const behind = (((t * 0.75 - turn - ring * 0.07) % 1) + 1) % 1
      const comet = (1 - behind) ** 2.2
      return goal(around + 0.85, full * (0.65 + 0.35 * comet), 0.28 + 0.72 * comet)
    }
    case 'listening': {
      const side = Math.abs(wrap(around + Math.PI / 2))
      const level = 0.5 + 0.5 * Math.sin(t * 5.1 + side * 2.6) * Math.sin(t * 3.3 + side * 4.7 + 1)
      if (design.rings.length > 2) {
        const lit = ease((level * 1.15 - r / 0.9 + 0.25) * 4)
        return goal(around, full * (0.25 + 0.75 * lit), 0.24 + 0.76 * lit)
      }
      // Too few rings to light up in turn: here the needles themselves grow outwards
      if (ring > 0) return goal(around, full * 0.3, 0.38)
      const length = full * (0.3 + 0.95 * level)
      const from = 1 - full * 1.25 + length / 2
      return { x: Math.cos(around) * from, y: Math.sin(around) * from, angle: around, length, glow: 0.4 + 0.6 * level }
    }
    case 'writing': {
      const at = t % 4.4
      const written = ease((at / 3 - turn) * of * 0.8) * (1 - ease(((at - 3.4) / 0.8 - turn) * of * 0.3))
      // Gaps between words, except in the outer line
      const ink = ring === 0 || (nth * 5 + ring * 3) % 7 > 1 ? written : 0.25 * written
      return goal(around + Math.PI / 2, Math.min(full * 1.2, gap * 0.64) * (0.3 + 0.7 * ink), 0.28 + 0.6 * ink)
    }
    case 'done': {
      if (ring === 0) return goal(around + Math.PI / 2, gap * 1.02, 0.5)
      const [count, scale] = design.tick
      const inner = design.rings.slice(1, ring).reduce((sum, [, c]) => sum + c, 0) + nth
      return tickPart(inner % count, count, scale)
    }
    default: {
      // Two waves run round, and turn the needles from across the ring to along it
      const wave = Math.sin(around * 2 - t * 2.2 + ring * 0.9)
      return goal(around + (Math.PI / 2) * (0.5 + 0.5 * wave), full * (0.75 + 0.25 * Math.abs(wave)), 0.36 + 0.64 * ease(0.5 + 0.5 * wave))
    }
  }
}

/** Moves a needle towards its goal: it swings like a compass needle and dims like a lamp. `dt` in s */
export function swing(n: Needle, goal: Goal, dt: number) {
  for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
    const h = Math.min(left, 1 / 120)
    // Both ends are alike, so it never turns further than a quarter
    n.spin += ((wrap((goal.angle - n.angle) * 2) / 2) * 140 - n.spin * 15) * h
    n.angle += n.spin * h
  }
  const k = 1 - Math.exp(-Math.min(dt, 0.1) * 11)
  n.x += (goal.x - n.x) * k
  n.y += (goal.y - n.y) * k
  n.length += (goal.length - n.length) * k
  n.glow += (goal.glow - n.glow) * k
}
