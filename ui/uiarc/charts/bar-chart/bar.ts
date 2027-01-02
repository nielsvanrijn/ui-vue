export interface BarItem {
  /** Stable identity, such as an ISO date: a bar whose key survives a change keeps its place and morphs */
  key: string
  /** Full label for the headline and screen readers, such as "Tue, Sep 15" */
  label: string
  /** Short label under the bar, such as "T"; leave it out to keep the axis quiet */
  axisLabel?: string
  value: number
}

/** Room above the top gridline */
export const TOP = 12
/** Share of its slot that a bar fills, and its widest size */
const FILL = 0.58
const MAX_BAR = 28
const RADIUS = 4
/** Least room between two axis labels */
const LABEL_GAP = 10

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
export const widthOf = (slot: number) => Math.min(slot * FILL, MAX_BAR)

/** The smallest step of 1, 2, 3 or 5 that covers the data in four rows or fewer, so ranges often share steps */
export function scaleFor(max: number): { top: number, ticks: number[] } {
  if (max <= 0) return { top: 1, ticks: [0] }
  const safe = Math.max(max, 1)
  const magnitude = 10 ** Math.floor(Math.log10(safe / 4))
  for (const factor of [1, 2, 3, 5, 10]) {
    const step = factor * magnitude
    const rows = Math.ceil(safe / step)
    if (rows <= 4) return { top: rows * step, ticks: Array.from({ length: rows + 1 }, (_, row) => row * step) }
  }
  return { top: safe, ticks: [0, safe] }
}

/** A column with a square foot and a softly rounded data end */
export function barPath(x: number, w: number, h: number, base: number) {
  const f = (v: number) => v.toFixed(2)
  if (w <= 0 || h <= 0.01) return `M${f(x)} ${base}H${f(x + Math.max(w, 0))}Z`
  const r = Math.min(RADIUS, w / 2, h)
  const top = base - h
  return `M${f(x)} ${base}V${f(top + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(top)}H${f(x + w - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w)} ${f(top + r)}V${base}Z`
}

/**
 * Axis labels that fit: all of them, else every second, third and so on, counted back from the latest.
 * Each comes with its offset from the centre of its bar, which keeps the outer labels inside the plot.
 */
export function fittingLabels(data: BarItem[], width: number, sizes: Record<string, number>) {
  const fitting = new Map<string, number>()
  if (!width) return fitting
  const labels = data.flatMap((item, i) => {
    const size = item.axisLabel ? sizes[item.axisLabel] : undefined
    if (size === undefined) return []
    const centre = width - (data.length - i - 0.5) * (width / data.length)
    const left = clamp(centre - size / 2, 0, Math.max(0, width - size))
    return [{ key: item.key, size, left, offset: left - centre }]
  }).reverse()
  for (let stride = 1; stride <= labels.length; stride++) {
    const picked = labels.filter((_, rank) => rank % stride === 0)
    if (stride < labels.length && !picked.every((l, i) => !i || l.left + l.size + LABEL_GAP <= picked[i - 1]!.left)) continue
    for (const l of picked) fitting.set(l.key, l.offset)
    break
  }
  return fitting
}
