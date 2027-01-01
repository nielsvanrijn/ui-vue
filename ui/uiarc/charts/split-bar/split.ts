export interface SplitSegment {
  id: string
  label: string
  value: number
  /** Any CSS colour. By default the four chart series, then two neutrals for catch-all shares */
  color?: string
}

/** Width of a text in the label font, in px */
export type Measure = (text: string, bold?: boolean) => number

export interface Slot {
  id: string
  label: string
  pct: string
  /** 0 when the segment is hidden or has no value */
  share: number
}

export interface Place {
  /** Edges in parts of the bar */
  from: number
  to: number
  /** What fits inside the segment */
  inside: 'full' | 'pct' | 'none'
  /** Left edge and width of the label under the bar, in px */
  out?: { x: number, width: number }
}

export interface Layout { places: Record<string, Place>, short: boolean, lane: boolean }

/** Left inset of a label, the space between name and percentage, and between two labels under the bar */
export const INSET = 10
export const WORD = 5
const OUT_WORD = 4
const OUT_GAP = 12
/** Room around the texts before they count as fitting */
const ROOM_FULL = 26
const ROOM_PCT = 19
const MIN_PCT = 55.5
/** A highlighted segment grows by this much of the bar, or until its own label fits */
const GROW = 0.045
const MOST = 0.6

const fullWidth = (s: Slot, measure: Measure) => measure(s.label) + WORD + measure(s.pct, true)

/** The shares with one of them widened; the others give way in proportion */
function widen(slots: Slot[], active: string | null, width: number, measure: Measure) {
  const it = slots.find(s => s.id === active)
  if (!it?.share || it.share > 0.9999) return slots.map(s => s.share)
  const label = Math.min((fullWidth(it, measure) + ROOM_FULL + 2) / width, MOST)
  const grown = Math.min(Math.max(it.share + GROW, label), (1 + it.share) / 2)
  const size = Math.max(grown, it.share)
  return slots.map(s => s === it ? size : s.share * (1 - size) / (1 - it.share))
}

/** Pushes labels apart from left to right, then back from the right edge. They always fit together */
function spread(items: { centre: number, width: number }[], width: number) {
  const x: number[] = []
  items.forEach((it, i) => {
    const after = i ? x[i - 1]! + items[i - 1]!.width + OUT_GAP : 0
    x.push(Math.max(after, it.centre - it.width / 2))
  })
  for (let i = items.length - 1, edge = width; i >= 0; i--) {
    x[i] = Math.max(0, Math.min(x[i]!, edge - items[i]!.width))
    edge = x[i]! - OUT_GAP
  }
  return x
}

export function layoutOf(slots: Slot[], active: string | null, width: number, measure: Measure): Layout {
  const places: Record<string, Place> = {}
  let at = 0
  widen(slots, active, width, measure).forEach((size, i) => {
    const s = slots[i]!
    const px = size * width
    const inside = !size
      ? 'none'
      : px >= fullWidth(s, measure) + ROOM_FULL
        ? 'full'
        : px >= Math.max(MIN_PCT, measure(s.pct, true) + ROOM_PCT) ? 'pct' : 'none'
    places[s.id] = { from: at, to: Math.min(1, at += size), inside }
  })

  let outside = slots.filter(s => s.share && places[s.id]!.inside === 'none')
  const names = (s: Slot) => measure(s.label) + OUT_WORD + measure(s.pct, true) + 3
  const numbers = (s: Slot) => measure(s.pct, true)
  const fits = (of: (s: Slot) => number) => outside.reduce((sum, s) => sum + of(s) + OUT_GAP, -OUT_GAP) <= width
  const short = !fits(names)
  // The legend still names the smallest ones when even the numbers have no room
  while (short && outside.length && !fits(numbers)) {
    const least = outside.reduce((a, b) => b.share < a.share ? b : a)
    outside = outside.filter(s => s !== least)
  }
  const items = outside.map((s) => {
    const { from, to } = places[s.id]!
    return { centre: (from + to) / 2 * width, width: (short ? numbers : names)(s) }
  })
  spread(items, width).forEach((x, i) => (places[outside[i]!.id]!.out = { x, width: items[i]!.width }))
  return { places, short, lane: outside.length > 0 }
}
