export interface BrushDatum {
  /** A Date or epoch milliseconds, in ascending order */
  date: Date | number
  value: number
}
export interface BrushAnnotation {
  date: Date | number
  /** Printed beside the marker */
  label: string
  /** Longer note for the tooltip and the table */
  description?: string
}
export interface Point { t: number, value: number }
export interface Smooth extends Point { low: number, high: number }
export type Span = [start: number, end: number]

export const DAY = 86_400_000

const utc = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options })
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const full = utc({ weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
const day = utc({ month: 'short', day: 'numeric' })
const month = utc({ month: 'short' })
const year = utc({ year: 'numeric' })
const short = utc({ month: 'short', day: 'numeric', year: 'numeric' })
export const formatCompact = (v: number) => compact.format(v)
export const formatGrouped = (v: number) => grouped.format(v)
export const formatFull = (d: Date) => full.format(d)
export const formatShort = (t: number) => short.format(t)

export const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))
export const time = (date: Date | number) => typeof date === 'number' ? date : date.getTime()
export const clean = (v: number) => Number(v.toPrecision(12))

/** Gridlines from zero: the smallest step of 1, 2, 2.5 or 5 that covers the data in four rows or fewer */
export function niceTop(high: number) {
  const hi = Math.max(high, 1)
  const magnitude = 10 ** Math.floor(Math.log10(hi / 4))
  for (const factor of [1, 2, 2.5, 5, 10]) {
    const step = factor * magnitude
    const top = Math.ceil(hi / step) * step
    if (top / step <= 4 + 1e-9) return { top: clean(top), step: clean(step) }
  }
  return { top: hi, step: hi / 4 }
}

/** Calendar ticks that fit the width: days, weeks, months, quarters and years, each on a real boundary */
export function timeTicks(start: number, end: number, width: number) {
  const room = Math.max(2, Math.floor(width / 76))
  const span = end - start
  const ticks: { t: number, label: string }[] = []
  for (const days of [1, 2, 7, 14]) {
    if (span / (days * DAY) > room) continue
    let t = Math.ceil(start / DAY) * DAY
    if (days >= 7) while (new Date(t).getUTCDay() !== 1) t += DAY
    for (; t <= end; t += days * DAY) ticks.push({ t, label: day.format(t) })
    return ticks
  }
  for (const months of [1, 2, 3, 6, 12]) {
    if (span / (months * 30.44 * DAY) > room) continue
    const first = new Date(start)
    let y = first.getUTCFullYear()
    let m = first.getUTCMonth() + (first.getUTCDate() > 1 || first.getUTCHours() > 0 ? 1 : 0)
    for (;;) {
      y += Math.floor(m / 12)
      m %= 12
      const t = Date.UTC(y, m, 1)
      if (t > end) return ticks
      if (m % months === 0) ticks.push({ t, label: m ? month.format(t) : year.format(t) })
      m++
    }
  }
  for (let y = new Date(start).getUTCFullYear() + 1; Date.UTC(y, 0, 1) <= end; y++) ticks.push({ t: Date.UTC(y, 0, 1), label: String(y) })
  return ticks
}

/** First index at or after `t` */
export function lowerBound(points: Point[], t: number) {
  let low = 0
  let high = points.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (points[middle]!.t < t) low = middle + 1
    else high = middle
  }
  return low
}

/** A centred seven point average with its low to high band; the band is averaged once more so that its edges ease */
export function smoothen(points: Point[]): Smooth[] {
  const near = <T>(all: T[], i: number) => all.slice(Math.max(0, i - 3), i + 4)
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
  const raw = points.map((_, i) => {
    const v = near(points, i).map(p => p.value)
    return { value: mean(v), low: Math.min(...v), high: Math.max(...v) }
  })
  return points.map((p, i) => {
    const around = near(raw, i)
    return { t: p.t, value: raw[i]!.value, low: mean(around.map(r => r.low)), high: mean(around.map(r => r.high)) }
  })
}

/** A line through the points in view. Past two points per pixel each column keeps its low and high, so spikes survive */
export function linePath<P extends Point>(points: P[], from: number, to: number, x: (t: number) => number, y: (v: number) => number, width: number, read: (p: P) => number = p => p.value) {
  const slice = points.slice(Math.max(0, from), Math.min(points.length, to))
  if (!slice.length) return ''
  const at = (p: P) => `${x(p.t).toFixed(1)},${y(read(p)).toFixed(1)}`
  if (slice.length <= width * 2) return `M${slice.map(at).join('L')}`
  const parts: string[] = []
  let column: number | undefined
  let low = slice[0]!
  let high = low
  const flush = () => parts.push(...(low.t < high.t ? [low, high] : [high, low]).map(at))
  for (const p of slice) {
    const now = Math.floor(x(p.t))
    if (now !== column) {
      if (column !== undefined) flush()
      column = now
      low = high = p
      continue
    }
    if (read(p) < read(low)) low = p
    if (read(p) > read(high)) high = p
  }
  flush()
  return `M${parts.join('L')}`
}
