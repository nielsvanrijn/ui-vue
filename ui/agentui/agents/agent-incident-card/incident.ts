export interface IncidentPoint { time: number, value: number }
export type IncidentStatus = 'ongoing' | 'recovering' | 'resolved'

export interface IncidentChange {
  id: string
  /** In ms since 1970 */
  time: number
  label: string
  /** A change that may have caused it, or the fix */
  kind?: 'change' | 'fix'
}

export interface IncidentRun {
  id: string
  label: string
  error: string
  /** Iconify name, e.g. of the tool that failed */
  icon?: string
}

const DAY = 86_400_000

export function percentFormat(value: number) {
  const p = value * 100
  return `${p > 0 && p < 1 ? p.toFixed(1) : Math.round(p)}%`
}

export function elapsed(ms: number) {
  const m = Math.floor(ms / 60_000)
  if (m < 1) return '<1m'
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 24) return m % 60 ? `${h}h ${m % 60}m` : `${h}h`
  return h % 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${Math.floor(h / 24)}d`
}

export function timeFormat(span: number) {
  const format = new Intl.DateTimeFormat('en-US', span > DAY
    ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { hour: '2-digit', minute: '2-digit' })
  return (time: number) => format.format(time)
}

/** Fewer points for a long history: the lowest and highest of each stretch stay, so no spike is lost */
export function thin(points: IncidentPoint[], max = 180) {
  if (points.length <= max) return points
  const size = (points.length - 2) / (max / 2 - 1)
  const out = [points[0]!]
  for (let from = 1; from < points.length - 1; from += size) {
    const part = points.slice(Math.floor(from), Math.min(points.length - 1, Math.floor(from + size)))
    if (!part.length) continue
    const low = part.reduce((a, b) => (b.value < a.value ? b : a))
    const high = part.reduce((a, b) => (b.value > a.value ? b : a))
    out.push(...(low === high ? [low] : low.time < high.time ? [low, high] : [high, low]))
  }
  out.push(points.at(-1)!)
  return out
}

/** The value of the line at a moment between two points */
export function valueAt(points: IncidentPoint[], time: number) {
  const i = points.findIndex(p => p.time >= time)
  if (i < 0) return points.at(-1)?.value ?? 0
  const b = points[i]!
  const a = points[i - 1]
  if (!a || b.time === a.time) return b.value
  return a.value + ((time - a.time) / (b.time - a.time)) * (b.value - a.value)
}

/** A smooth line that never overshoots its points (monotone cubic) */
export function smoothPath(p: [number, number][]) {
  const n = p.length
  if (!n) return ''
  if (n === 1) return `M${p[0]![0]} ${p[0]![1]}`
  const slope: number[] = []
  for (let i = 0; i < n - 1; i++) slope.push((p[i + 1]![1] - p[i]![1]) / (p[i + 1]![0] - p[i]![0] || 1))
  const tangent = p.map((_, i) => {
    if (i === 0) return slope[0]!
    if (i === n - 1) return slope[n - 2]!
    const [a, b] = [slope[i - 1]!, slope[i]!]
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
  let d = `M${p[0]![0].toFixed(2)} ${p[0]![1].toFixed(2)}`
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = p[i]!
    const [x1, y1] = p[i + 1]!
    const h = (x1 - x0) / 3
    d += `C${(x0 + h).toFixed(2)} ${(y0 + tangent[i]! * h).toFixed(2)} ${(x1 - h).toFixed(2)} ${(y1 - tangent[i + 1]! * h).toFixed(2)} ${x1.toFixed(2)} ${y1.toFixed(2)}`
  }
  return d
}
