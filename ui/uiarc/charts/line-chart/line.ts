export interface LineChartSeries {
  /** Stable identity; a series keeps its line when the data changes, so the path morphs */
  key: string
  /** Name in the legend, the tooltip and the table */
  label: string
  /** Any CSS colour; the accent for the first series, then quieter neutral steps */
  color?: string
  /** Dashed stroke, for a previous period or a target */
  dashed?: boolean
  /** Faint tint under the line; on for the first series */
  area?: boolean
}
export interface LineChartDatum {
  /** Stable identity, such as an ISO date */
  key: string
  /** Full label for the tooltip and screen readers, such as "Tue, Sep 15" */
  label: string
  /** Short label on the axis; leave it out to keep the axis quiet at that point */
  axisLabel?: string
  /** One value per series key; a missing value counts as zero */
  values: Record<string, number | undefined>
}
export type Point = [x: number, value: number]
export interface Scale { min: number, max: number, ticks: number[] }

export const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))
const clean = (v: number) => Number(v.toPrecision(12))

/** Gridlines: the smallest step of 1, 2, 2.5 or 5 that covers the data in four rows or fewer, from zero unless the data dips below it */
export function niceScale(low: number, high: number): Scale {
  const lo = Math.min(0, low)
  const hi = Math.max(high, lo + 1)
  const magnitude = 10 ** Math.floor(Math.log10((hi - lo) / 4))
  for (const factor of [1, 2, 2.5, 5, 10]) {
    const step = factor * magnitude
    const bottom = Math.floor(lo / step) * step
    const top = Math.ceil(hi / step) * step
    const rows = Math.round((top - bottom) / step)
    if (rows <= 4) return { min: clean(bottom), max: clean(top), ticks: Array.from({ length: rows + 1 }, (_, i) => clean(bottom + i * step)) }
  }
  return { min: lo, max: hi, ticks: [lo, hi] }
}

/** The line through every value, sampled on x from 0 to 1 in data units. Monotone cubic tangents: it never swings past the data */
export function curveFor(values: number[], smooth: boolean): Point[] {
  if (values.length < 2) return values.flatMap((v): Point[] => [[0, v], [1, v]])
  const last = values.length - 1
  const step = 1 / last
  if (!smooth) return values.map((v, i) => [i * step, v])
  const slopes = values.slice(1).map((v, i) => (v - values[i]!) / step)
  const tangents = values.map((_, i) => {
    const a = slopes[i - 1]
    const b = slopes[i]
    if (a === undefined || b === undefined) return slopes[0]!
    return (Math.sign(a) + Math.sign(b)) * Math.min(Math.abs(a), Math.abs(b), Math.abs(a + b) / 4) || 0
  })
  if (last > 1) {
    tangents[0] = (3 * slopes[0]! - tangents[1]!) / 2
    tangents[last] = (3 * slopes[last - 1]! - tangents[last - 1]!) / 2
  }
  const samples = clamp(Math.round(192 / last), 1, 16)
  const points: Point[] = []
  for (let i = 0; i < last; i++) {
    const from = values[i]!
    const to = values[i + 1]!
    for (let k = 0; k < samples; k++) {
      const t = k / samples
      const t2 = t * t
      const t3 = t2 * t
      const value = (2 * t3 - 3 * t2 + 1) * from + (t3 - 2 * t2 + t) * step * tangents[i]! + (3 * t2 - 2 * t3) * to + (t3 - t2) * step * tangents[i + 1]!
      points.push([(i + t) * step, clamp(value, Math.min(from, to), Math.max(from, to))])
    }
  }
  points.push([1, values[last]!])
  return points
}

/** Value of a sampled line at x, straight between its points */
export function valueAt(line: Point[], x: number) {
  if (!line.length) return 0
  let low = 0
  let high = line.length - 1
  if (x <= line[low]![0]) return line[low]![1]
  if (x >= line[high]![0]) return line[high]![1]
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (line[middle]![0] < x) low = middle
    else high = middle
  }
  const [x0, y0] = line[low]!
  const [x1, y1] = line[high]!
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1)
}

const GRID = Array.from({ length: 241 }, (_, i) => i / 240)
/** Shared x positions, so a line that gains or loses points still flows */
export const sharedXs = (line: Point[]) => [...new Set([...GRID, ...line.map(([x]) => x)])].sort((a, b) => a - b)

/** Axis labels that fit: at most one per 76 pixels, counted back from the latest */
export function axisPicks(data: LineChartDatum[], width: number) {
  const labelled = data.flatMap((d, i) => d.axisLabel ? [i] : [])
  const stride = Math.ceil(labelled.length / Math.max(2, Math.floor(width / 76)))
  return width ? labelled.filter((_, i) => (labelled.length - 1 - i) % stride === 0) : []
}

/** cubic-bezier(0.65, 0, 0.35, 1) */
export function easeInOut(p: number) {
  const bezier = (t: number, a: number, b: number) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3
  let low = 0
  let high = 1
  for (let i = 0; i < 20; i++) {
    const t = (low + high) / 2
    if (bezier(t, 0.65, 0.35) < p) low = t
    else high = t
  }
  return bezier(low, 0, 1)
}

const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
export const formatGrouped = (v: number) => grouped.format(v)
export const formatCompact = (v: number) => compact.format(v)
