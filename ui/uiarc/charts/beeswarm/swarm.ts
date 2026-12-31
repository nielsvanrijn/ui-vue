export interface SwarmItem {
  /** Lets a dot flow between layouts */
  id: string
  label: string
  category: string
  /** Value per metric key */
  values: Record<string, number>
  /** Value per attribute that can split the swarm into rows */
  groups?: Record<string, string>
}
export interface SwarmMetric {
  key: string
  label: string
  scale?: 'linear' | 'log'
  format?: (value: number) => string
  /** Values on the axis; as `format` by default */
  formatTick?: (value: number) => string
}
export interface SwarmCategory {
  key: string
  label: string
  color?: string
}
export type SwarmRange = [from: number, to: number]

/** Room between the outermost values and the edges */
const EDGE = 8
/** Air between two dots */
const GAP = 1
const LEAST_RADIUS = 1.4

const plain = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, useGrouping: 'min2' })
export const formatPlain = (v: number) => plain.format(v)

/** Largest or smallest 1, 2 or 5 (and zeros) around a value */
function round(v: number, up: boolean) {
  const unit = 10 ** Math.floor(Math.log10(v) + 1e-9)
  const steps = [1, 2, 5, 10].map(s => s * unit)
  return up ? steps.find(s => s >= v * (1 - 1e-9))! : steps.findLast(s => s <= v * (1 + 1e-9))!
}

export function createScale(values: number[], log: boolean, width: number) {
  const room = Math.max(1, width - 2 * EDGE)
  let from = 0
  let to = 1
  let ticks: number[] = []
  if (log) {
    const positive = values.filter(v => v > 0)
    from = round(positive.length ? positive.reduce((a, b) => Math.min(a, b)) : 1, false)
    to = round(positive.length ? positive.reduce((a, b) => Math.max(a, b)) : 10, true)
    if (from === to) to *= 10
    for (let p = Math.ceil(Math.log10(from) - 1e-9); 10 ** p <= to * (1 + 1e-9); p++) ticks.push(10 ** p)
    if (ticks.length < 2) ticks = [from, to]
  }
  else if (values.length) {
    from = values.reduce((a, b) => Math.min(a, b))
    to = values.reduce((a, b) => Math.max(a, b))
    const count = Math.max(2, Math.min(5, Math.round(width / 120)))
    const step = round((to - from || Math.abs(to) || 1) / count, true)
    from = Math.floor(from / step) * step
    to = Math.max(from + step, Math.ceil(to / step) * step)
    for (let i = 0; from + i * step <= to + step / 1e6; i++) ticks.push(Number((from + i * step).toPrecision(12)))
  }
  const a = log ? Math.log10(from) : from
  const b = log ? Math.log10(to) : to
  return {
    ticks,
    toX: (v: number) => EDGE + (((log ? Math.log10(Math.max(v, from)) : v) - a) / (b - a)) * room,
    toValue: (x: number) => {
      const v = a + ((x - EDGE) / room) * (b - a)
      return log ? 10 ** v : v
    },
  }
}

/** Offsets from the centre line: each dot in turn, left to right, takes the free spot nearest to it */
function pack(xs: number[], size: number) {
  const ys: number[] = []
  let half = 0
  let first = 0
  for (const x of xs) {
    while (first < ys.length && x - xs[first]! >= size) first++
    const spots = [0]
    for (let i = first; i < ys.length; i++) {
      const reach = Math.sqrt(Math.max(0, size * size - (x - xs[i]!) ** 2))
      spots.push(ys[i]! - reach, ys[i]! + reach)
    }
    spots.sort((p, q) => Math.abs(p) - Math.abs(q) || p - q)
    const free = (y: number) => {
      for (let i = first; i < ys.length; i++) {
        if ((x - xs[i]!) ** 2 + (y - ys[i]!) ** 2 < size * size - 1e-6) return false
      }
      return true
    }
    const y = spots.find(free)!
    ys.push(y)
    half = Math.max(half, Math.abs(y))
  }
  return { ys, half }
}

/** Packs every row with one radius: as large as the width allows, smaller until the densest row fits `room` */
export function packRows(rows: number[][], width: number, room: number) {
  let radius = Math.max(2.4, Math.min(4.6, width / 128))
  for (;;) {
    const packed = rows.map(xs => pack(xs, 2 * radius + GAP))
    if (radius <= LEAST_RADIUS || packed.every(p => p.half + radius <= room / 2)) return { radius, offsets: packed.map(p => p.ys) }
    radius = Math.max(LEAST_RADIUS, radius * 0.88)
  }
}
