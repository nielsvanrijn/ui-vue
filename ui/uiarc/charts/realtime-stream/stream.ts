export interface StreamPoint {
  /** Epoch milliseconds, in ascending order */
  t: number
  value: number
  /** Short tag for a reading that stands out, such as "Spike" */
  anomaly?: string
}
/** The value axis: what the bottom and the top of the plot stand for */
export interface Domain { low: number, high: number }

export const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))

const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
export const formatGrouped = (v: number) => grouped.format(v)
export const formatClock = (t: number) => clock.format(t)

/** Decimals of a reading, so that a counting readout does not flicker between "2" and "2.35" */
export const decimalsOf = (v: number) => Math.min(4, (String(v).split('.')[1] ?? '').length)

/** First index at or after `t` */
export function lowerBound(points: readonly StreamPoint[], t: number) {
  let low = 0
  let high = points.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (points[middle]!.t < t) low = middle + 1
    else high = middle
  }
  return low
}

/** Room around the readings. Readings that never go below zero keep zero as their floor */
export function domainOf(points: readonly StreamPoint[], min?: number, max?: number): Domain {
  let low = Infinity
  let high = -Infinity
  for (const p of points) {
    low = Math.min(low, p.value)
    high = Math.max(high, p.value)
  }
  if (low > high) low = high = 0
  const floor = low >= 0 ? 0 : -Infinity
  const least = Math.abs(high) * 0.1 || 1
  const short = Math.max(0, least - (high - low)) / 2
  low -= short
  high += short
  low = min ?? Math.max(floor, low - (high - low) * 0.18)
  high = max ?? high
  return { low, high: high > low ? high : low + least }
}

/** Round values for two or three gridlines */
export function ticksOf({ low, high }: Domain) {
  const rough = (high - low) / 3
  const size = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].find(f => f * size >= rough * 0.999)! * size
  const ticks: number[] = []
  // One step more than the axis: a line just above the highest reading may still fit
  for (let v = Math.ceil(low / step); v * step <= high + step; v++) ticks.push(Number((v * step).toPrecision(12)))
  return ticks
}

const STEPS = [1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1200, 1800, 3600, 7200, 21_600, 43_200, 86_400]

/** Ages for the labels under the plot, in seconds: fewer as it gets narrower */
export function agesOf(windowMs: number, width: number) {
  const seconds = windowMs / 1000
  const step = STEPS.find(s => (s / seconds) * width >= 90) ?? seconds
  return Array.from({ length: Math.floor(seconds / step + 1e-6) + 1 }, (_, i) => i * step)
}
export function ageLabel(seconds: number) {
  if (!seconds) return 'now'
  if (seconds % 3600 === 0) return `−${seconds / 3600}h`
  return seconds % 60 ? `−${Number(seconds.toFixed(1))}s` : `−${seconds / 60}m`
}

/**
 * Slopes of a curve that never swings past its points. The slope at a point grows while the head moves away from it,
 * so the piece that is already drawn does not jump when the next reading arrives.
 */
export function slopesOf(points: readonly StreamPoint[], head: number, ease: number) {
  const rise = (i: number) => (points[i + 1]!.value - points[i]!.value) / (points[i + 1]!.t - points[i]!.t || 1)
  return points.map((p, i) => {
    if (!i || i === points.length - 1) return 0
    const a = rise(i - 1)
    const b = rise(i)
    if (a * b <= 0) return 0
    const before = p.t - points[i - 1]!.t
    const after = points[i + 1]!.t - p.t
    const mean = (a * after + b * before) / (before + after || 1)
    return Math.sign(a) * Math.min(Math.abs(mean), 2 * Math.abs(a), 2 * Math.abs(b)) * clamp((head - p.t) / ease, 0, 1)
  })
}

type Piece = [t1: number, v1: number, t2: number, v2: number, t: number, v: number]

/** The curve as Bézier pieces that end at the head, also halfway between two readings */
export function curve(points: readonly StreamPoint[], slopes: readonly number[], head: number) {
  const pieces: Piece[] = []
  let t = points[0]?.t ?? head
  let value = points[0]?.value ?? 0
  for (let i = 1; i < points.length && t < head; i++) {
    const b = points[i]!
    const span = b.t - t
    const u = Math.min(1, (head - t) / span)
    const mix = (from: number, to: number) => from + (to - from) * u
    const c1 = value + (slopes[i - 1]! * span) / 3
    const c2 = b.value - (slopes[i]! * span) / 3
    const first = mix(value, c1)
    const middle = mix(c1, c2)
    const second = mix(first, middle)
    const end = mix(second, mix(middle, mix(c2, b.value)))
    pieces.push([t + (span * u) / 3, first, t + (span * u * 2) / 3, second, t + span * u, end])
    t += span * u
    value = end
  }
  return { pieces, t, value }
}

/** Scale of a marker `ms` after the head reached it: it springs in with one overshoot */
export const popAt = (ms: number) => ms > 420 ? 1 : 1 - Math.exp(-ms / 46) * Math.cos(ms / 31)
