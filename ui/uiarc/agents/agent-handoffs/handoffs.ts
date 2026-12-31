export type HandoffGlyphName = 'merge' | 'split' | 'check' | 'search' | 'spark'

export interface HandoffAgent {
  id: string
  name: string
  /** Iconify name of a logo; or use the `mark` slot */
  icon?: string
  /** A dot glyph for an agent of your own */
  glyph?: HandoffGlyphName
}

export interface Handoff {
  /** Agent ids */
  from: string
  to: string
  /** What was passed on, in a few words */
  note: string
  /** A band with more tokens is wider */
  tokens: number
  /** How long the receiver then worked */
  seconds: number
}

export interface Dot {
  x: number
  y: number
  /** Fixed per dot, 0 to 1 */
  chance: number
}

export interface Band {
  /** Work passed on runs above the row, work sent back below it */
  up: boolean
  /** Lanes of dots from the outside in; every lane has the same number */
  lanes: { dots: Dot[], phase: number, jitter: number }[]
}

export const PANEL = 236
/** Half the height of an agent, and the middle of the row */
const HALF = 18
const ROW = PANEL * 0.57
/** Room between the outer dots and the edge of the panel */
const MARGIN = 16
const MOST_LANES = 5

/** A repeatable number between 0 and 1 */
export const chance = (a: number, b: number, c: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453
  return v - Math.floor(v)
}

function centresOf(count: number, width: number) {
  const inset = Math.min(62, width / 2)
  return Array.from({ length: count }, (_, i) => count === 1 ? width / 2 : inset + ((width - 2 * inset) * i) / (count - 1))
}

/** The place at `s` along an arch: up one side, over a rounded top, down the other side */
function along(s: number, left: number, right: number, base: number, rise: number, radius: number, out: number, dir: number): [number, number] {
  const side = rise - radius
  const r = radius + out
  const arc = (Math.PI / 2) * r
  const top = right - left - 2 * radius
  if (s < side) return [left - out, base - dir * s]
  s -= side
  if (s < arc) {
    const a = s / r
    return [left + radius - Math.cos(a) * r, base - dir * (side + Math.sin(a) * r)]
  }
  s -= arc
  if (s < top) return [left + radius + s, base - dir * (rise + out)]
  s -= top
  if (s < arc) {
    const a = s / r
    return [right - radius + Math.sin(a) * r, base - dir * (side + Math.cos(a) * r)]
  }
  return [right + out, base - dir * (side - (s - arc))]
}

export function layBands(agents: HandoffAgent[], handoffs: Handoff[], width: number, small: boolean): Band[] {
  const xs = centresOf(agents.length, width)
  const at = new Map(agents.map((a, i) => [a.id, i]))
  const gap = small ? 3.5 : 5.6
  const step = small ? 4 : 6.6
  const most = Math.max(...handoffs.map(h => h.tokens), 1)
  const list = handoffs.map((h, order) => {
    const from = at.get(h.from) ?? 0
    const to = at.get(h.to) ?? 0
    return {
      order,
      from,
      to,
      up: to > from,
      low: Math.min(from, to),
      high: Math.max(from, to),
      lanes: Math.max(1, Math.round(MOST_LANES * Math.sqrt(h.tokens / most))),
      level: 1,
    }
  })

  // Short bands lie closest to the row; one that crosses or spans another goes over it
  const placed: typeof list = []
  for (const b of [...list].sort((a, c) => (a.high - a.low) - (c.high - c.low) || a.order - c.order)) {
    const under = placed.filter(o => o.up === b.up && o.low < b.high && b.low < o.high)
    b.level = 1 + Math.max(0, ...under.map(o => o.level))
    placed.push(b)
  }

  const pitch = xs.length > 1 ? xs[1]! - xs[0]! : width
  const leg = Math.min(20, pitch * 0.2)
  return list.map((b) => {
    if (b.from === b.to) return { up: b.up, lanes: [] }
    const same = list.filter(o => o.up === b.up)
    const levels = Math.max(...same.map(o => o.level))
    const widest = Math.max(...same.filter(o => o.level === levels).map(o => o.lanes))
    const dir = b.up ? 1 : -1
    const base = ROW - dir * HALF
    const room = (b.up ? base : PANEL - base) - MARGIN - ((widest - 1) / 2) * gap
    const rise = room * (b.level / levels) ** 1.12
    const left = xs[b.low]! + leg
    const right = xs[b.high]! - leg
    const radius = Math.max(0, Math.min(20, (right - left) / 2, rise))
    const straight = 2 * (rise - radius) + (right - left - 2 * radius)
    const count = Math.max(2, Math.floor((straight + Math.PI * radius) / step))
    return {
      up: b.up,
      lanes: Array.from({ length: b.lanes }, (_, l) => {
        const out = Math.max(-radius, ((b.lanes - 1) / 2 - l) * gap)
        const length = straight + Math.PI * (radius + out)
        return {
          phase: (l * 4 + Math.floor(chance(b.order, l, 3) * 4)) % 11,
          jitter: chance(b.order, l, 5) * 2 - 1,
          dots: Array.from({ length: count }, (_, k): Dot => {
            const s = ((b.up ? k : count - 1 - k) + 0.5) * (length / count)
            const [x, y] = along(s, left, right, base, rise, radius, out, dir)
            return { x, y, chance: chance(b.order, l, k + 7) }
          }),
        }
      }),
    }
  })
}

/** When each handoff starts, and the end of the job */
export function startsOf(handoffs: Handoff[]) {
  let t = 0
  const starts = handoffs.map((h) => {
    const at = t
    t += h.seconds
    return at
  })
  return { starts, total: t }
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`

export const tokens = (n: number) => `${n < 1000 ? n : `${Number((n / 1000).toFixed(1))}k`} tokens`
