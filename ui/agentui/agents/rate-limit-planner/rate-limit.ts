export interface PlannedRun {
  id: string
  name: string
  /** Start, in minutes after midnight */
  at: number
  /** Peak tokens per minute */
  peak: number
  /** Minutes until the run reaches its peak */
  rise?: number
  /** Minutes until its load has halved again */
  halfLife?: number
  days?: 'daily' | 'weekdays' | 'weekend'
  color?: string
}

export const DAY = 1440
export const PALETTE = ['#0190fe', '#a651f0', '#13b3a0', '#ee3e9e', '#34b862', '#f28a2e', '#0abde3', '#e5484d']

/** Softens the bend from the climb into the decay, in minutes. */
const KNEE = 28
/** The bar ends where the load drops under this share of its peak. */
const TAIL = 0.12

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

export interface Run extends Required<Omit<PlannedRun, 'days' | 'color'>> {
  rel: number
  dur: number
  color: string
  index: number
}

/** Cleans API values and moves a start onto the window, in minutes after its start. */
export function normalize(run: PlannedRun, index: number, startHour: number): Run {
  const rise = Math.max(1, num(run.rise, 30))
  const halfLife = Math.max(1, num(run.halfLife, 45))
  const at = ((Math.round(num(run.at, 0)) % DAY) + DAY) % DAY
  return {
    id: run.id,
    name: run.name || 'Untitled run',
    at,
    peak: Math.max(0, num(run.peak, 0)),
    rise,
    halfLife,
    rel: (at - startHour * 60 + DAY * 2) % DAY,
    dur: tailEnd(rise, halfLife),
    color: run.color || PALETTE[index % PALETTE.length]!,
    index,
  }
}

const decay = (d: number, halfLife: number) => 0.5 ** ((Math.sqrt(d * d + KNEE * KNEE) - KNEE) / halfLife)

function tailEnd(rise: number, halfLife: number) {
  const k = KNEE + Math.log2(1 / TAIL) * halfLife
  return Math.ceil((rise + Math.sqrt(k * k - KNEE * KNEE)) / 5) * 5
}

export function loadAt(run: Pick<Run, 'peak' | 'rise' | 'halfLife'>, dt: number) {
  if (dt < 0) return 0
  if (dt < run.rise) {
    const t = dt / run.rise
    return run.peak * t * t * (3 - 2 * t)
  }
  return run.peak * decay(dt - run.rise, run.halfLife)
}

/** Load per minute of the window, for one run started at `rel`. */
export function curve(run: Run, rel = run.rel) {
  const out = new Float64Array(DAY)
  for (let m = Math.max(0, Math.floor(rel)); m < DAY; m++) out[m] = loadAt(run, m - rel)
  return out
}

export function sum(curves: Float64Array[]) {
  const out = new Float64Array(DAY)
  for (const c of curves) for (let m = 0; m < DAY; m++) out[m]! += c[m]!
  return out
}

export interface Peak { value: number, minute: number }

export function peakOf(total: ArrayLike<number>, from = 0): Peak {
  let value = 0
  let minute = from
  for (let m = from; m < DAY; m++) if (total[m]! > value) { value = total[m]!; minute = m }
  return { value, minute }
}

/** Contiguous stretches over the limit, from `from` on. */
export function overRanges(total: ArrayLike<number>, limit: number, from = 0) {
  const out: [number, number][] = []
  let start = -1
  for (let m = from; m <= DAY; m++) {
    const over = m < DAY && total[m]! > limit
    if (over && start < 0) start = m
    if (!over && start >= 0) { out.push([start, m]); start = -1 }
  }
  return out
}

/** Sum of squares from `from` on: lower means the load is spread out more evenly. */
function cost(total: ArrayLike<number>, from: number, limit: number) {
  let s = 0
  for (let m = from; m < DAY; m++) {
    const v = total[m]!
    s += v * v + (v > limit ? (v - limit) * limit * 40 : 0)
  }
  return s
}

/** The start for `run` that spreads the load most; `home` pulls it gently towards where it was. */
export function bestSlot(run: Run, rest: Float64Array, min: number, max: number, limit: number, home?: number, step = 15) {
  let best = min
  let bestCost = Infinity
  for (let rel = Math.ceil(min / step) * step; rel <= max; rel += step) {
    const c = curve(run, rel)
    const t = new Float64Array(DAY)
    for (let m = 0; m < DAY; m++) t[m] = rest[m]! + c[m]!
    const v = cost(t, min, limit) + (home == null ? 0 : run.peak * run.peak * Math.abs(rel - home) * 0.05)
    if (v < bestCost - 1e-6) { bestCost = v; best = rel }
  }
  return best
}

/** Nearest start, either way, at which the day stays under the limit. */
export function nearestFit(run: Run, rest: Float64Array, min: number, max: number, limit: number, from: number) {
  const fits = (rel: number) => {
    const c = curve(run, rel)
    for (let m = min; m < DAY; m++) if (rest[m]! + c[m]! > limit) return false
    return true
  }
  for (let d = 5; d < DAY; d += 5) {
    for (const rel of [from - d, from + d]) if (rel >= min && rel <= max && fits(rel)) return rel
  }
  return null
}

export const clock = (rel: number, startHour: number) => {
  const m = ((Math.round(rel) + startHour * 60) % DAY + DAY) % DAY
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export const kilo = (v: number) => (v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}k` : `${Math.round(v)}`)

export const tokens = (v: number) => (v >= 1e6 ? `${Math.round(v / 1e6)}M` : v >= 1000 ? `${Math.round(v / 1000)}k` : `${Math.round(v)}`)

/** Smooth path through evenly spaced points (Catmull-Rom as cubic Béziers). */
export function smoothPath(pts: [number, number][]) {
  if (!pts.length) return ''
  const f = (n: number) => Math.round(n * 100) / 100
  let d = `M ${f(pts[0]![0])} ${f(pts[0]![1])}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!
    const p1 = pts[i]!
    const p2 = pts[i + 1]!
    const p3 = pts[i + 2] ?? p2
    d += ` C ${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)}, ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)}, ${f(p2[0])} ${f(p2[1])}`
  }
  return d
}

const PATTERNS = [0b010111101, 0b101010111, 0b110011101, 0b111010101, 0b000101111, 0b011110101, 0b101111010, 0b111101001]

/** A 3×3 pixel pattern per run, picked from its id. */
export function pattern(id: string) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const bits = PATTERNS[h % PATTERNS.length]!
  return Array.from({ length: 9 }, (_, i) => (bits >> (8 - i)) & 1)
}
