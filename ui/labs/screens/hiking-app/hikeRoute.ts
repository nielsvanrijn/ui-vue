export interface RoutePoint { x: number, y: number }

export interface Route {
  /** Evenly spaced along the way, first to last */
  line: RoutePoint[]
  path: string
  /** How far along each given point lies, 0–1 */
  parts: number[]
}

const STEPS = 240

/** A smooth way through the points, resampled so that equal steps are equal distances */
export function createRoute(points: [number, number][]): Route {
  const raw: RoutePoint[] = []
  const knots: number[] = []
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))]!
  for (let i = 0; i < points.length - 1; i++) {
    const [p, a, b, n] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    knots.push(raw.length)
    for (let s = 0; s < 24; s++) {
      const t = s / 24
      const mix = (k: 0 | 1) => 0.5 * (2 * a[k] + (b[k] - p[k]) * t + (2 * p[k] - 5 * a[k] + 4 * b[k] - n[k]) * t * t + (3 * a[k] - p[k] - 3 * b[k] + n[k]) * t ** 3)
      raw.push({ x: mix(0), y: mix(1) })
    }
  }
  knots.push(raw.length)
  raw.push({ x: at(points.length)[0], y: at(points.length)[1] })

  const far = [0]
  for (let i = 1; i < raw.length; i++) far.push(far[i - 1]! + Math.hypot(raw[i]!.x - raw[i - 1]!.x, raw[i]!.y - raw[i - 1]!.y))
  const total = far.at(-1)!
  const line: RoutePoint[] = []
  for (let n = 0, i = 0; n <= STEPS; n++) {
    const goal = total * n / STEPS
    while (i < far.length - 2 && far[i + 1]! < goal) i++
    const t = Math.min(1, (goal - far[i]!) / (far[i + 1]! - far[i]!))
    line.push({ x: raw[i]!.x + (raw[i + 1]!.x - raw[i]!.x) * t, y: raw[i]!.y + (raw[i + 1]!.y - raw[i]!.y) * t })
  }
  return {
    line,
    path: `M${line.map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}`,
    parts: knots.map(i => far[i]! / total),
  }
}

/** Place and heading (degrees, 0 is up) at `part` of the way */
export function placeOn(route: Route, part: number) {
  const f = Math.max(0, Math.min(1, part)) * STEPS
  const i = Math.min(STEPS - 1, Math.floor(f))
  const [a, b] = [route.line[i]!, route.line[i + 1]!]
  const [from, to] = [route.line[Math.max(0, i - 3)]!, route.line[Math.min(STEPS, i + 4)]!]
  return {
    x: a.x + (b.x - a.x) * (f - i),
    y: a.y + (b.y - a.y) * (f - i),
    heading: Math.atan2(to.x - from.x, from.y - to.y) * 180 / Math.PI,
  }
}
