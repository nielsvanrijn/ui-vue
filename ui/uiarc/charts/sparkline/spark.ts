export type Point = [x: number, y: number]

/** Room above the highest and below the lowest point */
const INSET = 5

/** A smooth line through every point, in unit space with y upwards. Monotone cubic tangents: it never swings past the data */
export function curveOf(data: number[]): Point[] {
  const min = Math.min(...data)
  const span = Math.max(...data) - min
  const ys = data.map(v => span ? (v - min) / span : 0.5)
  const last = ys.length - 1
  const step = 1 / last
  const slopes = ys.slice(1).map((y, i) => (y - ys[i]!) / step)
  const tangents = ys.map((_, i) => {
    const a = slopes[i - 1]
    const b = slopes[i]
    if (a === undefined || b === undefined) return slopes[0]!
    return (Math.sign(a) + Math.sign(b)) * Math.min(Math.abs(a), Math.abs(b), Math.abs(a + b) / 4) || 0
  })
  if (last > 1) {
    tangents[0] = (3 * slopes[0]! - tangents[1]!) / 2
    tangents[last] = (3 * slopes[last - 1]! - tangents[last - 1]!) / 2
  }
  const samples = Math.max(1, Math.min(16, Math.round(128 / last)))
  const points: Point[] = []
  for (let i = 0; i < last; i++) {
    for (let k = 0; k < samples; k++) {
      const t = k / samples
      const t2 = t * t
      const t3 = t2 * t
      const y = (2 * t3 - 3 * t2 + 1) * ys[i]! + (t3 - 2 * t2 + t) * step * tangents[i]! + (3 * t2 - 2 * t3) * ys[i + 1]! + (t3 - t2) * step * tangents[i + 1]!
      points.push([(i + t) * step, Math.min(1, Math.max(0, y))])
    }
  }
  points.push([1, ys[last]!])
  return points
}

/** Value of a sampled line at x, straight between its points */
export function valueAt(line: Point[], x: number) {
  let low = 0
  let high = line.length - 1
  if (x <= line[low]![0]) return line[low]![1]
  if (x >= line[high]![0]) return line[high]![1]
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (line[middle]![0] < x) low = middle
    else high = middle
  }
  const [x0, y0] = line[low]!
  const [x1, y1] = line[high]!
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1)
}

/** The drawing for one frame, in pixels; `at` is the cursor from 0 to 1 */
export function drawingOf(line: Point[], w: number, h: number, at: number) {
  const toY = (y: number) => INSET + (1 - y) * (h - INSET * 2)
  const points = line.map(([x, y]): Point => [x * w, toY(y)])
  const path = `M${points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join('L')}`
  const x = at * w
  const y = toY(valueAt(line, at))
  // A line without length and with round ends is a true circle
  return { points, path, fill: `${path}L${w},${h}L0,${h}Z`, dot: `M${x.toFixed(2)},${y.toFixed(2)}h0`, x }
}

/** Where the pen is once `progress` of the line's length is drawn */
export function penAt(points: Point[], progress: number) {
  const steps = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i]![0], y - points[i]![1]))
  let left = progress * steps.reduce((sum, s) => sum + s, 0)
  for (let i = 0; i < steps.length; i++) {
    const from = points[i]![0]
    if (left <= steps[i]!) return from + (points[i + 1]![0] - from) * (steps[i] ? left / steps[i]! : 1)
    left -= steps[i]!
  }
  return points.at(-1)![0]
}

/** cubic-bezier(0.65, 0, 0.35, 1), slow at both ends like a pen */
export function penEase(p: number) {
  const bezier = (t: number, a: number, b: number) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3
  let low = 0
  let high = 1
  for (let i = 0; i < 20; i++) {
    const t = (low + high) / 2
    if (bezier(t, 0.65, 0.35) < p) low = t
    else high = t
  }
  return bezier(low, 0, 1)
}
