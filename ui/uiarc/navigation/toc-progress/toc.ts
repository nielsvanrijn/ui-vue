export interface TocProgressItem {
  /** Id of the heading element in the article */
  id: string
  label: string
  /** Lane of the line and indent of the label. Default 1 */
  level?: 1 | 2 | 3
}

/** Pixels per level, for the line as well as the labels */
export const LANE = 12
const START = 5
/** Height of a bend between two lanes */
const BEND = 14
const PARTS = 14
/** The line runs on past the last heading, for the text below it */
const TAIL = 9.5

interface Row { level: number, top: number, height: number }
type Point = [x: number, y: number, length: number]

export interface Line {
  d: string
  height: number
  points: Point[]
  /** Length of the line at each heading, and at its end */
  stops: number[]
}

/** One line through the middle of every row, with an S on the border between two rows of another level */
export function lineOf(rows: Row[]): Line {
  const points: Point[] = []
  const stops: number[] = []
  const add = (x: number, y: number) => {
    const last = points.at(-1)
    points.push([x, y, last ? last[2] + Math.hypot(x - last[0], y - last[1]) : 0])
  }
  rows.forEach((row, i) => {
    const x = START + (row.level - 1) * LANE
    const middle = row.top + row.height / 2
    const before = rows[i - 1]
    if (before && before.level !== row.level) {
      const from = START + (before.level - 1) * LANE
      for (let n = 0; n <= PARTS; n++) {
        const t = n / PARTS
        const s = t * t * (3 - 2 * t)
        // A cubic Bézier that leaves and arrives upright, with its handles at half the height
        add(from + (x - from) * s, row.top + BEND * (1.5 * t * (1 - t) ** 2 + 1.5 * t * t * (1 - t) + t ** 3 - 0.5))
      }
    }
    add(x, middle)
    stops.push(points.at(-1)![2])
  })
  const end = points.at(-1)
  if (end) {
    add(end[0], end[1] + TAIL)
    stops.push(points.at(-1)![2])
  }
  const last = rows.at(-1)
  return {
    d: points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(''),
    height: last ? last.top + last.height : 0,
    points,
    stops,
  }
}

export function pointAt({ points }: Line, length: number): [x: number, y: number] {
  let low = 0
  let high = points.length - 1
  while (high - low > 1) {
    const mid = (low + high) >> 1
    if (points[mid]![2] <= length) low = mid
    else high = mid
  }
  const [ax, ay, from] = points[low]!
  const [bx, by, to] = points[high]!
  const share = to > from ? Math.min(1, (length - from) / (to - from)) : 0
  return [ax + (bx - ax) * share, ay + (by - ay) * share]
}

/** Value at `position` (index plus share of the way to the next) in a list of numbers */
export function between(list: number[], position: number) {
  const i = Math.max(0, Math.min(list.length - 2, Math.floor(position)))
  const a = list[i] ?? 0
  return a + ((list[i + 1] ?? a) - a) * (position - i)
}

export interface Article {
  /** Top of each heading in the scrolled content, and where that content ends */
  tops: number[]
  view: number
  max: number
  offset: number
}

/**
 * Index of the section plus how far through it. The reading line sits `offset` below the top, and sinks to the
 * bottom edge over the last screen, so that every section is passed before the scroll ends.
 */
export function readAt({ tops, view, max, offset }: Article, scroll: number) {
  if (max <= 0 || tops.length < 2) return 0
  const room = Math.max(0, view - offset)
  const reach = Math.min(room, max)
  const left = Math.max(0, max - scroll)
  const line = scroll + offset + (left < reach ? room * (1 - left / reach) ** 2 : 0)
  const n = tops.length - 1
  if (line >= tops[n]! - 0.5) return n
  for (let i = n - 1; i >= 0; i--) {
    if (line >= tops[i]!) return i + (line - tops[i]!) / (tops[i + 1]! - tops[i]!)
  }
  return 0
}
