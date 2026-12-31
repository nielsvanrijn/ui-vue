export interface DonutDatum {
  /** Keeps a segment's place and colour when the data changes, so that its arc morphs */
  key: string
  label: string
  value: number
  /** Any CSS colour; the shared series colours by default, then neutral steps */
  color?: string
}
export interface Slice extends DonutDatum { members?: DonutDatum[] }
/** Turns of the ring, clockwise from the top */
export interface Arc { start: number, end: number }

export const OTHER = '__other'
export const TAU = Math.PI * 2
/** Between two segments, in px */
const GAP = 3
const NEUTRAL = [56, 42, 32]

const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 0 })
export const formatGrouped = (v: number) => grouped.format(v)
export const formatShare = (share: number) => share > 0 && share < 0.01 ? '<1%' : percent.format(share)

const grey = (part: number) => `color-mix(in oklab, var(--ui-text) ${part}%, var(--ui-bg))`
export const seriesColor = (i: number) => i < 4 ? `var(--arc-series-${i + 1})` : grey(NEUTRAL[(i - 4) % NEUTRAL.length]!)
export const otherColor = grey(26)

/** Small parts join one "Other" segment, but only when at least two would */
export function sliceData(data: DonutDatum[], groupBelow: number, maxSegments: number, otherLabel: string): Slice[] {
  const parts = data.filter(d => d.value > 0)
  const total = parts.reduce((sum, d) => sum + d.value, 0)
  if (!total) return []
  const ranked = [...parts].sort((a, b) => b.value - a.value)
  const keep = new Set(ranked.filter((d, rank) => d.value / total >= groupBelow && rank < maxSegments - 1).map(d => d.key))
  const rest = parts.filter(d => !keep.has(d.key))
  if (rest.length < 2) return parts
  return [...parts.filter(d => keep.has(d.key)), { key: OTHER, label: otherLabel, value: rest.reduce((sum, d) => sum + d.value, 0), members: rest }]
}

/** Arcs in data order; a hidden slice closes to a point where it sits */
export function layout(slices: Slice[], hidden: Set<string>) {
  const size = (s: Slice) => hidden.has(s.key) ? 0 : s.value
  const total = slices.reduce((sum, s) => sum + size(s), 0) || 1
  let at = 0
  return new Map<string, Arc>(slices.map((s) => {
    const start = at
    at += size(s) / total
    return [s.key, { start, end: at }]
  }))
}

/** Half the gap; a lone segment closes it as the rest empties, and becomes a whole ring without a jump */
const halfGap = (R: number, turns: number) => Math.min(GAP / 2, ((1 - turns) * TAU * R) / 2)

/** Below a couple of pixels a segment fades instead of drawing a hairline */
export function presence(R: number, { start, end }: Arc) {
  const turns = end - start
  if (turns >= 1 - 1e-6) return 1
  const breadth = Math.sin(Math.min(turns * Math.PI, Math.PI / 2)) * R - halfGap(R, turns)
  return Math.min(1, Math.max(0, (breadth - 1) / 3))
}

export const n2 = (v: number) => (Math.round(v * 100) / 100).toString()

/**
 * A ring segment with rounded corners. Its sides run parallel to the radius, so the gap is as wide inside as outside.
 * A thin one narrows to a wedge and then to nothing, so a closing segment never pops.
 */
export function sector(c: number, R: number, r: number, { start, end }: Arc, corner: number) {
  const turns = end - start
  if (turns <= 1e-6) return ''
  const at = (radius: number, angle: number) => `${n2(c + radius * Math.cos(angle))} ${n2(c + radius * Math.sin(angle))}`
  const arc = (radius: number, large: number, sweep: number, to: string) => `A${n2(radius)} ${n2(radius)} 0 ${large} ${sweep} ${to}`
  const up = -Math.PI / 2
  if (turns >= 1 - 1e-6) return `M${at(R, up)}${arc(R, 1, 1, at(R, -up))}${arc(R, 1, 1, at(R, up))}ZM${at(r, up)}${arc(r, 1, 0, at(r, -up))}${arc(r, 1, 0, at(r, up))}Z`
  const p = halfGap(R, turns)
  const a0 = start * TAU + up
  const a1 = end * TAU + up
  const s = Math.sin(Math.min((a1 - a0) / 2, Math.PI / 2))
  if (s * R <= p + 1e-6) return ''
  const side = (t: number, angle: number, sign: number) => `${n2(c + t * Math.cos(angle) - sign * p * Math.sin(angle))} ${n2(c + t * Math.sin(angle) + sign * p * Math.cos(angle))}`
  const band = (R - r) / 2
  const wide = s >= 0.9999
  const ro = Math.max(0, Math.min(corner, band, wide ? Infinity : (s * R - p) / (1 + s)))
  const dO = Math.asin(Math.min(1, (p + ro) / (R - ro)))
  const tO = Math.sqrt(Math.max(0, (R - ro) ** 2 - (p + ro) ** 2))
  let d = `M${side(tO, a0, 1)}`
  if (ro > 0.01) d += arc(ro, 0, 1, at(R, a0 + dO))
  d += arc(R, a1 - a0 - 2 * dO > Math.PI ? 1 : 0, 1, at(R, a1 - dO))
  if (ro > 0.01) d += arc(ro, 0, 1, side(tO, a1, -1))
  if (s * r > p + 1e-6 || wide) {
    const ri = Math.max(0, Math.min(corner, band, wide ? Infinity : (s * r - p) / (1 - s)))
    const dI = Math.asin(Math.min(1, (p + ri) / (r + ri)))
    const tI = Math.sqrt(Math.max(0, (r + ri) ** 2 - (p + ri) ** 2))
    d += `L${side(tI, a1, -1)}`
    if (ri > 0.01) d += arc(ri, 0, 1, at(r, a1 - dI))
    d += arc(r, a1 - a0 - 2 * dI > Math.PI ? 1 : 0, 0, at(r, a0 + dI))
    if (ri > 0.01) d += arc(ri, 0, 1, side(tI, a0, 1))
  }
  else d += `L${at(p / s, (a0 + a1) / 2)}`
  return `${d}Z`
}
