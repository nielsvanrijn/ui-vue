export interface RaceItem {
  /** Keeps a bar's identity through the frames */
  id: string
  label: string
  group?: string
}
export interface RaceFrame {
  period: string
  /** Value per item id; a missing id counts as zero */
  values: Record<string, number>
}
export interface RaceGroup {
  id: string
  label: string
}

/** Slopes that never overshoot a frame's value (Fritsch–Carlson) */
function slopes(v: number[]) {
  const d = v.slice(1).map((x, i) => x - v[i]!)
  return v.map((_, i) => {
    const a = d[i - 1] ?? d[0] ?? 0
    const b = d[i] ?? d.at(-1) ?? 0
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
}

/** Values between the frames, so that bars grow evenly instead of from month to month */
export function createRace(items: RaceItem[], frames: RaceFrame[]) {
  const values = items.map(r => frames.map(f => f.values[r.id] ?? 0))
  const tangents = values.map(slopes)
  const last = Math.max(0, frames.length - 1)

  function valueAt(item: number, t: number) {
    const v = values[item]!
    const m = tangents[item]!
    const i = Math.max(0, Math.min(last - 1, Math.floor(t)))
    const x = t - i
    if (x <= 0 || !last) return v[i] ?? 0
    const x2 = x * x
    const x3 = x2 * x
    return v[i]! * (2 * x3 - 3 * x2 + 1) + m[i]! * (x3 - 2 * x2 + x) + v[i + 1]! * (3 * x2 - 2 * x3) + m[i + 1]! * (x3 - x2)
  }
  return { last, valueAt }
}

const STEPS = [1, 2, 5]

/** Smallest round step (1, 2 or 5 and zeros) that is at least `least` */
export function niceStep(least: number) {
  if (!(least > 0)) return 1
  const unit = 10 ** Math.floor(Math.log10(least))
  return (STEPS.find(s => s * unit >= least) ?? 10) * unit
}

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 3 })
export const formatCompact = (v: number) => compact.format(v)
