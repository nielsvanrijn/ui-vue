export interface ChordGroup {
  /** Keeps an arc's identity between datasets */
  id: string
  label: string
  category?: string
}
export interface ChordCategory {
  id: string
  label: string
}

/** Angles in radians, clockwise from the top */
export type Span = [from: number, to: number]
export interface Ribbon {
  /** Indexes of its two groups, a < b */
  a: number
  b: number
  spanA: Span
  spanB: Span
  /** Flow from a to b, and back */
  there: number
  back: number
}

const TURN = Math.PI * 2
/** Gap between two arcs */
const GAP = 0.06

/** The diagonal and anything that is no positive number count as nothing */
export const flow = (matrix: number[][], from: number, to: number) => {
  const v = matrix[from]?.[to]
  return from !== to && v && v > 0 && Number.isFinite(v) ? v : 0
}

/** Arcs as long as what each group sends; within an arc the flows go to the next group first, clockwise */
export function createChords(count: number, matrix: number[][]) {
  const each = Array.from({ length: count }, (_, i) => i)
  const sent = each.map(i => each.reduce((sum, j) => sum + flow(matrix, i, j), 0))
  const received = each.map(i => each.reduce((sum, j) => sum + flow(matrix, j, i), 0))
  const total = sent.reduce((a, b) => a + b, 0)
  const gap = count > 1 ? Math.min(GAP, (TURN * 0.25) / count) : 0
  const unit = total ? (TURN - gap * count) / total : 0
  const arcs: Span[] = []
  const ends = new Map<string, Span>()
  let at = gap / 2
  for (const i of each) {
    const from = at
    for (let k = 1; k < count; k++) {
      const j = (i + k) % count
      const to = at + flow(matrix, i, j) * unit
      ends.set(`${i}-${j}`, [at, to])
      at = to
    }
    arcs.push([from, at])
    at += gap
  }
  const ribbons: Ribbon[] = each.flatMap(a => each.slice(a + 1).map(b => ({
    a,
    b,
    spanA: ends.get(`${a}-${b}`)!,
    spanB: ends.get(`${b}-${a}`)!,
    there: flow(matrix, a, b),
    back: flow(matrix, b, a),
  })))
  return { sent, received, total, arcs, ribbons }
}

const spot = (c: number, r: number, angle: number) => `${(c + r * Math.sin(angle)).toFixed(2)} ${(c - r * Math.cos(angle)).toFixed(2)}`
const large = (from: number, to: number) => to - from > Math.PI ? 1 : 0

/** Part of a ring; `inset` pixels are left out at both ends */
export function arcPath(c: number, inner: number, outer: number, [from, to]: Span, inset = 0) {
  const ends = (r: number): Span => {
    const cut = Math.min(inset / r, (to - from) / 2)
    return [from + cut, to - cut]
  }
  const [a, b] = ends(outer)
  const [p, q] = ends(inner)
  if (b - a < 1e-4) return ''
  return `M${spot(c, outer, a)}A${outer} ${outer} 0 ${large(a, b)} 1 ${spot(c, outer, b)}L${spot(c, inner, q)}A${inner} ${inner} 0 ${large(p, q)} 0 ${spot(c, inner, p)}Z`
}

/** Two ends on the ring, joined by curves that bend through the centre */
export function ribbonPath(c: number, r: number, [a, b]: Span, [p, q]: Span) {
  if (b - a + q - p < 1e-4) return ''
  const arc = (from: number, to: number) => `A${r} ${r} 0 ${large(from, to)} 1 ${spot(c, r, to)}`
  return `M${spot(c, r, a)}${arc(a, b)}Q${c} ${c} ${spot(c, r, p)}${arc(p, q)}Q${c} ${c} ${spot(c, r, a)}Z`
}
