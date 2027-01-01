export interface StreamSeries {
  /** Stable identity: a layer keeps its place and colour across data changes */
  key: string
  label: string
  /** Any CSS colour; by default the chart series for the first four layers, then greys */
  color?: string
}

export interface StreamDatum {
  key: string
  /** Full label for the tooltip and screen readers, such as "Week of Sep 14" */
  label: string
  /** Short label on the time axis; leave it out to keep the axis quiet here */
  axisLabel?: string
  /** One value per series key; missing and negative values count as zero */
  values: Record<string, number | undefined>
}

export type StreamOffset = 'wiggle' | 'silhouette' | 'zero'

/** Every layer is resampled onto this many points, so that datasets of any length morph into each other */
export const SAMPLES = 161

const SHADES = [30, 18, 24, 14]
export const colorOf = (series: StreamSeries, i: number) => series.color
  ?? (i === 0 ? 'var(--arc-accent)' : i < 4 ? `var(--arc-series-${i + 1})` : `color-mix(in oklab, var(--ui-text) ${SHADES[(i - 4) % SHADES.length]}%, var(--ui-bg))`)

/** Layers from bottom to top: the first in the middle and the rest alternating above and below it, or in order on a flat baseline */
export function stackOrder(count: number, offset: StreamOffset) {
  const order = Array.from({ length: count }, (_, i) => i)
  if (offset === 'zero') return order
  return order.reduce<number[]>((list, i) => i % 2 ? [...list, i] : [i, ...list], [])
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** Monotone cubic tangents: the curve never swings past the data or below zero */
export function resample(raw: number[]): number[] {
  const values = raw.map(v => Math.max(0, v || 0))
  if (values.length < 2) return Array.from({ length: SAMPLES }, () => values[0] ?? 0)
  const last = values.length - 1
  const slopes = values.slice(1).map((v, i) => v - values[i]!)
  const tangents = values.map((_, i) => {
    const a = slopes[i - 1]
    const b = slopes[i]
    if (a === undefined || b === undefined) return 0
    return (Math.sign(a) + Math.sign(b)) * Math.min(Math.abs(a), Math.abs(b), Math.abs(a + b) / 4) || 0
  })
  if (last > 1) {
    tangents[0] = (3 * slopes[0]! - tangents[1]!) / 2
    tangents[last] = (3 * slopes[last - 1]! - tangents[last - 1]!) / 2
  }
  else tangents[0] = tangents[1] = slopes[0]!
  return Array.from({ length: SAMPLES }, (_, k) => {
    const at = (k / (SAMPLES - 1)) * last
    const i = Math.min(last - 1, Math.floor(at))
    const t = at - i
    const t2 = t * t
    const t3 = t2 * t
    const a = values[i]!
    const b = values[i + 1]!
    const v = (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * tangents[i]! + (3 * t2 - 2 * t3) * b + (t3 - t2) * tangents[i + 1]!
    return clamp(v, Math.min(a, b), Math.max(a, b))
  })
}

/** The line under the stack. Wiggle follows Byron and Wattenberg, minus its linear drift so that the stream stays level */
export function baseline(layers: number[][], offset: StreamOffset): number[] {
  const line = Array.from({ length: SAMPLES }, () => 0)
  if (offset === 'zero' || !layers.length) return line
  const totals = line.map((_, j) => layers.reduce((sum, layer) => sum + layer[j]!, 0))
  if (offset === 'silhouette') return totals.map(total => -total / 2)
  for (let j = 1; j < SAMPLES; j++) {
    let total = 0
    let weighted = 0
    let below = 0
    for (const layer of layers) {
      const change = layer[j]! - layer[j - 1]!
      total += layer[j]!
      weighted += (below + change / 2) * layer[j]!
      below += change
    }
    line[j] = line[j - 1]! - (total ? weighted / total : 0)
  }
  const centers = line.map((v, j) => v + totals[j]! / 2)
  const mx = (SAMPLES - 1) / 2
  const my = centers.reduce((sum, v) => sum + v, 0) / SAMPLES
  let up = 0
  let across = 0
  centers.forEach((v, j) => {
    up += (j - mx) * (v - my)
    across += (j - mx) ** 2
  })
  return line.map((v, j) => v - (my + (up / across) * (j - mx)))
}

/** Axis labels that fit: at most one per 72 pixels, counted back from the latest */
export function axisPicks(data: StreamDatum[], width: number) {
  const labelled = data.flatMap((d, i) => d.axisLabel ? [i] : [])
  if (!width || !labelled.length) return []
  const stride = Math.ceil(labelled.length / Math.max(2, Math.floor(width / 72)))
  return labelled.filter((_, i) => (labelled.length - 1 - i) % stride === 0)
}
