export type DotMatrixVariant = 'wave' | 'spiral' | 'rain' | 'ripple' | 'snake' | 'scan' | 'bars' | 'spin'
export type DotMatrixState = 'loading' | 'success' | 'error'

/** Dots per side */
export const SIDE = 5
const LAST = SIDE - 1
const MID = LAST / 2

const TAU = 2 * Math.PI
const wrap = (v: number) => v - Math.floor(v)
const clamp = (v: number) => Math.min(1, Math.max(0, v))
export const smooth = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v))
/** A soft peak at every whole number, dark halfway */
const swell = (turn: number) => ((1 + Math.cos(TAU * turn)) / 2) ** 3.2
/** A bright head that fades out over `length` behind it */
const tail = (behind: number, length: number) => clamp(1 - behind / length) ** 1.2

const dots = Array.from({ length: SIDE ** 2 }, (_, i) => {
  const c = i % SIDE
  const r = Math.floor(i / SIDE)
  const x = c - MID
  const y = r - MID
  return {
    r,
    c,
    x,
    y,
    far: Math.hypot(x, y),
    /** Clockwise from twelve, in turns */
    turn: wrap(Math.atan2(x, -y) / TAU),
  }
})
type Dot = typeof dots[number]
export const PLACES = dots.map(d => ({ x: d.c * 10 + 5, y: d.r * 10 + 5 }))

/** Ring from the outside in (0, 1, … and the centre alone), and the place on it clockwise from its top left corner */
function onRing({ r, c }: Dot) {
  const ring = Math.min(r, c, LAST - r, LAST - c)
  const side = LAST - 2 * ring
  if (!side) return { ring, at: 0, length: 1 }
  const [y, x] = [r - ring, c - ring]
  const at = y === 0 ? x : x === side ? side + y : y === side ? 3 * side - x : 4 * side - y
  return { ring, at, length: 4 * side }
}
const rings = dots.map(onRing)

/** Milliseconds per swing and the start of each column */
const BARS: [period: number, start: number][] = [[1434, 0.1], [1334, 0.14], [1484, 0], [1218, 0.25], [1252, 0.9]]
const DROPS: [period: number, start: number][] = [[1500, 0.1], [1240, 0.62], [1660, 0.35], [1380, 0.85], [1160, 0.48]]
const PULSE = (t: number) => 0.4 + 0.15 * Math.cos(TAU * t / 1746)

interface Pattern {
  /** Light of a dot from 0 to 1 after `t` ms */
  light: (dot: Dot, t: number, i: number) => number
  /** Dots fill from the lowest to the highest */
  order: (dot: Dot, i: number) => number
}

export const PATTERNS: Record<DotMatrixVariant, Pattern> = {
  wave: {
    light: ({ r, c }, t) => swell(t / 1500 - (r + c) * 0.0985),
    order: ({ r, c }) => c + r * 0.35,
  },
  spiral: {
    light: ({ far, turn }, t) => far ? swell(2 * turn + far * 0.14 - t / 1100) : PULSE(t),
    order: ({ far, turn }) => far ? turn + far * 0.001 : -1,
  },
  rain: {
    light: ({ r, c }, t) => {
      const [period, start] = DROPS[c % DROPS.length]!
      // The drop leaves the grid with its whole tail before the next one falls
      const behind = wrap(t / period + start) * (SIDE + 3.5) - 0.5 - r
      return behind < 0 ? smooth(1 + behind * 2) : tail(behind, 3.2)
    },
    order: ({ r, c }) => -r * SIDE + c,
  },
  ripple: {
    light: ({ far }, t) => {
      // Two rings at a time, 1.8 dots apart, that weaken on their way out
      const first = wrap(t / 1545) * 3.6
      const gap = [first, (first + 1.8) % 3.6].map(ring => Math.abs(ring - 0.3 - far))
      return (1 - far * 0.2) * Math.exp(-((Math.min(...gap) / 0.574) ** 2))
    },
    order: ({ far, turn }) => Math.round(far * 100) + turn,
  },
  snake: {
    light: (_, t, i) => {
      const { ring, at, length } = rings[i]!
      if (length === 1) return PULSE(t)
      const head = t / 1600 * length
      const behind = ring % 2 ? head + at : head - at
      return tail(wrap(behind / length) * length, length > 8 ? 5 : 3)
    },
    order: (_, i) => rings[i]!.ring * 100 + rings[i]!.at,
  },
  scan: {
    light: ({ r }, t) => {
      const now = wrap(t / 2100)
      const line = MID - MID * Math.cos(TAU * now)
      const pass = Math.acos(1 - r / MID) / TAU
      const since = Math.min(wrap(now - pass), wrap(now + pass))
      return Math.max(Math.exp(-(((line - r) / 0.55) ** 2)), 0.85 * tail(since, 0.34))
    },
    order: ({ r, c }) => r * SIDE + c,
  },
  bars: {
    light: ({ r, c }, t) => {
      const [period, start] = BARS[c % BARS.length]!
      const level = 3 + 1.8 * Math.cos(TAU * (t / period - start))
      return smooth(level - (LAST - r))
    },
    order: ({ r, c }) => c * SIDE - r,
  },
  spin: {
    light: ({ x, y, far }, t) => {
      if (!far) return 1
      const plus = !x || !y
      if (!plus && Math.abs(x) !== Math.abs(y)) return 0
      const on = smooth((1 + Math.cos(TAU * t / 1428)) / 2)
      return (Math.max(Math.abs(x), Math.abs(y)) > 1 ? 0.7 : 1) * (plus ? on : smooth((1 - Math.cos(TAU * t / 1428)) / 2))
    },
    order: ({ x, y }, i) => (!x || !y ? 0 : Math.abs(x) === Math.abs(y) ? 200 : 400) + Math.max(Math.abs(x), Math.abs(y)) * 50 + i,
  },
}

export const lightOf = (variant: DotMatrixVariant, t: number) => dots.map((d, i) => PATTERNS[variant].light(d, t, i))

/** Place of each dot in the order in which the variant fills */
export function rankOf(variant: DotMatrixVariant) {
  const keys = dots.map((d, i) => PATTERNS[variant].order(d, i))
  const order = keys.map((_, i) => i).sort((a, b) => keys[a]! - keys[b]!)
  const rank: number[] = []
  order.forEach((dot, place) => (rank[dot] = place))
  return rank
}

const glyph = (rows: string[]) => rows.flatMap(row => [...row].map(ch => Number(ch === '#')))
export const GLYPHS: Record<'success' | 'error', number[]> = {
  success: glyph([
    '.....',
    '....#',
    '...#.',
    '#.#..',
    '.#...',
  ]),
  error: glyph([
    '#...#',
    '.#.#.',
    '..#..',
    '.#.#.',
    '#...#',
  ]),
}
