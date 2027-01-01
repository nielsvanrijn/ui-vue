export interface RidgeSeries {
  /** Stable identity: a ridge that survives a data change morphs into its new shape */
  id: string
  label: string
  /** Raw observations; the ridge is a smoothed density of these */
  values: number[]
}

export interface RidgeStats { sorted: number[], n: number, min: number, max: number, q1: number, median: number, q3: number }

/** Points per ridge */
export const SAMPLES = 96

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

function quantile(sorted: number[], q: number) {
  const at = (sorted.length - 1) * q
  const low = sorted[Math.floor(at)] ?? 0
  return low + ((sorted[Math.ceil(at)] ?? 0) - low) * (at - Math.floor(at))
}

export function statsOf(values: number[]): RidgeStats {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b)
  return { sorted, n: sorted.length, min: sorted[0] ?? 0, max: sorted.at(-1) ?? 0, q1: quantile(sorted, 0.25), median: quantile(sorted, 0.5), q3: quantile(sorted, 0.75) }
}

/** Silverman's rule of thumb for the smoothing */
function bandwidthFor({ sorted, n, q1, q3 }: RidgeStats) {
  if (n < 2) return 1
  const mean = sorted.reduce((sum, v) => sum + v, 0) / n
  const sd = Math.sqrt(sorted.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (n - 1))
  return Math.max(1e-6, 0.9 * (Math.min(sd, (q3 - q1) / 1.34 || sd) || 1) * n ** -0.2)
}

export function niceStep(span: number, count: number) {
  const raw = span / Math.max(1, count) || 1
  const power = 10 ** Math.floor(Math.log10(raw))
  const unit = raw / power
  return (unit >= 5 ? 5 : unit >= 2 ? 2 : 1) * power
}

/** Gaussian kernel density, sampled evenly from `lo` to `hi` */
function density({ sorted, n }: RidgeStats, lo: number, hi: number, bandwidth: number) {
  const norm = 1 / (Math.max(1, n) * bandwidth * Math.sqrt(2 * Math.PI))
  return Array.from({ length: SAMPLES }, (_, i) => {
    const x = lo + ((hi - lo) * i) / (SAMPLES - 1)
    let sum = 0
    for (const v of sorted) {
      const u = (x - v) / bandwidth
      if (u > -5 && u < 5) sum += Math.exp(-0.5 * u * u)
    }
    return sum * norm
  })
}

/** One density per series on a shared domain; the tallest peak of all is 1 */
export function ridgesOf(series: RidgeSeries[], domain?: [number, number], bandwidth?: number) {
  const stats = series.map(s => statsOf(s.values))
  const widths = stats.map(s => bandwidth ?? bandwidthFor(s))
  const filled = stats.map((s, i) => ({ s, room: 2.5 * widths[i]! })).filter(({ s }) => s.n)
  let lo = domain?.[0] ?? Math.min(...filled.map(({ s, room }) => s.min - room))
  let hi = domain?.[1] ?? Math.max(...filled.map(({ s, room }) => s.max + room))
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo === hi) {
    lo = 0
    hi = 1
  }
  if (!domain) {
    const step = niceStep(hi - lo, 5)
    lo = Math.floor(lo / step) * step
    hi = Math.ceil(hi / step) * step
  }
  const curves = stats.map((s, i) => density(s, lo, hi, widths[i]!))
  const peak = Math.max(1e-9, ...curves.flat())
  return { stats, curves: curves.map(c => c.map(y => y / peak)), lo, hi }
}
