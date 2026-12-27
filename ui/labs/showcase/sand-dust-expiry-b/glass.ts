/** Shape of the hourglass in px, with the neck at 0,0 and the bulbs above and below it */
export const BULB = 92
const WIDE = 52
const NECK = 2.6
/** Share of a bulb that the sand fills */
const FILL = 0.6

/** Half the inner width of the glass at `y` px from the neck */
function half(y: number) {
  const t = Math.min(1, Math.abs(y) / BULB)
  const body = Math.sin(Math.min(1, t / 0.72) * Math.PI / 2) ** 1.7
  const end = t > 0.72 ? Math.sqrt(Math.max(0, 1 - ((t - 0.72) / 0.28) ** 2 * 0.62)) : 1
  return NECK + (WIDE - NECK) * body * end
}

type Point = [number, number]

function side(from: number, to: number): Point[] {
  const steps = 48
  return Array.from({ length: steps + 1 }, (_, i) => {
    const y = from + (to - from) * i / steps
    return [half(y), y]
  })
}

const LOWER: Point[] = [...side(0, BULB), ...side(BULB, 0).map(([x, y]): Point => [-x, y])]

const path = (points: Point[]) => `M${points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z`

/** Outline of both bulbs in one */
export const GLASS = path([...side(-BULB, BULB), ...side(BULB, -BULB).map(([x, y]): Point => [-x, y])])

const streak = (from: number, to: number) => `M${side(from, to).map(([x, y]) => `${(8 - x).toFixed(1)} ${y.toFixed(1)}`).join('L')}`

/** Reflections just inside the left of both bulbs */
export const GLINT = streak(-76, -44) + streak(48, 70)

function area(p: Point[]) {
  let sum = 0
  for (let i = 0; i < p.length; i++) {
    const [ax, ay] = p[i]!
    const [bx, by] = p[(i + 1) % p.length]!
    sum += ax * by - bx * ay
  }
  return Math.abs(sum) / 2
}

/** Part of a polygon that lies below `level` */
function below(p: Point[], level: number) {
  const out: Point[] = []
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!
    const b = p[(i + 1) % p.length]!
    if (a[1] >= level) out.push(a)
    if ((a[1] >= level) !== (b[1] >= level)) {
      const t = (level - a[1]) / (b[1] - a[1])
      out.push([a[0] + (b[0] - a[0]) * t, level])
    }
  }
  return out
}

const FULL = area(LOWER) * FILL

/**
 * Level of the sand in one bulb, in px below the neck as the viewer sees it, with the glass turned by
 * `angle` radians. `share` is how much of all the sand is in there.
 */
export function levelOf(bulb: 'top' | 'bottom', share: number, angle: number) {
  const turn = angle + (bulb === 'top' ? Math.PI : 0)
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  const p = LOWER.map(([x, y]): Point => [x * cos - y * sin, x * sin + y * cos])
  let lo = -BULB * 1.3
  let hi = BULB * 1.3
  const want = FULL * share
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2
    if (area(below(p, mid)) > want) lo = mid
    else hi = mid
  }
  return share > 0.001 ? (lo + hi) / 2 : BULB * 2
}

/** The sand under a level surface with a heap (positive) or a funnel (negative) in the middle */
export function sandBody(level: number, bump: number) {
  const points: Point[] = []
  for (let x = -130; x <= 130; x += 4) {
    const near = Math.max(0, 1 - Math.abs(x) / (Math.abs(bump) * 2 + 1))
    points.push([x, level - bump * near ** 1.15])
  }
  points.push([130, 260], [-130, 260])
  return path(points)
}
