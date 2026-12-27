/** The ragged edge of a burning note: what is left of it as a clip path, and the edge itself to char and glow */
export interface BurnEdge {
  clip: string
  line: string
  /** Y of the edge in px at `x` */
  at: (x: number) => number
}

const hash = (x: number, y: number) => {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return v - Math.floor(v)
}

/** Smooth 2D value noise, -0.5 to 0.5 */
function noise(x: number, y: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const fx = x - xi
  const fy = y - yi
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const top = hash(xi, yi) + (hash(xi + 1, yi) - hash(xi, yi)) * u
  const bottom = hash(xi, yi + 1) + (hash(xi + 1, yi + 1) - hash(xi, yi + 1)) * u
  return top + (bottom - top) * v - 0.5
}

/** Px the edge runs behind on the side away from where the fuse ends */
const LAG = 44
const REACH = 22

/** The edge at `progress` 0–1, eating down from the top of a `w` × `h` box; the left side is ahead */
export function burnEdge(w: number, h: number, progress: number, seed: number): BurnEdge {
  const front = (h + REACH * 2 + LAG) * progress - REACH
  const at = (x: number) => front - LAG * (Math.max(0, x) / w) ** 1.3 + noise(x * 0.018 + seed, front * 0.012) * 24 + noise(x * 0.07 + seed, front * 0.03) * 9 + noise(x * 0.3, front * 0.09 + seed) * 5
  const points: string[] = []
  for (let x = -2; x <= w + 3; x += 3) points.push(`${x} ${at(x).toFixed(1)}`)
  const line = `M${points.join('L')}`
  return { line, clip: `${line}L${w + 4} ${h + 60}L-2 ${h + 60}Z`, at }
}
