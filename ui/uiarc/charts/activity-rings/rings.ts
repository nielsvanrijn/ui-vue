export interface ActivityMetric {
  /** Key of the metric in each day's values */
  id: string
  label: string
  unit: string
  goal: number
  /** Any CSS colour */
  color?: string
}
export interface ActivityDay {
  id: string
  /** Full date, for assistive technology */
  label: string
  /** Shown under the day */
  short: string
  /** Value per metric id; a missing id counts as zero */
  values: Record<string, number>
}

/** The drawing is 220 units wide */
export const CENTER = 110
const OUTER = 105
const TICK = 11
const PITCH = 20

export const COLORS = ['var(--arc-link)', 'var(--arc-warning)', 'var(--arc-success)', 'var(--arc-orchid)']

/** Radii and tick marks of the nth ring from the outside; every ring has its ticks about as far apart */
export function ringOf(n: number) {
  const outer = OUTER - n * PITCH
  const inner = outer - TICK
  const middle = outer - TICK / 2
  // A multiple of four puts a tick at each quarter
  const count = Math.max(4, Math.round((2 * Math.PI * middle) / 11.3 / 4) * 4)
  const at = (r: number, a: number) => `${(CENTER + r * Math.sin(a)).toFixed(2)} ${(CENTER - r * Math.cos(a)).toFixed(2)}`
  const ticks = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * 2 * Math.PI
    return `M${at(inner, a)}L${at(outer, a)}`
  }).join('')
  return { middle, lap: inner - 5, ticks }
}

/** Radii and line width of the small rings in a 32 unit drawing */
export function smallRings(count: number) {
  const step = Math.min(4.5, 12 / Math.max(1, count - 1))
  return { width: (step / 4.5) * 3, radii: Array.from({ length: count }, (_, i) => 14 - i * step) }
}

const plain = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
export const formatNumber = (v: number) => plain.format(v)
