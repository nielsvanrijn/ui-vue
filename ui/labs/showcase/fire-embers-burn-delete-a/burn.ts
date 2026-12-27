/** The ragged edge of a burning row: what is left of it as a clip path, and the edge itself to char and glow */
export interface BurnEdge {
  clip: string
  line: string
  /** X of the edge in px at height `y` */
  at: (y: number) => number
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

const REACH = 24

/** The edge at `progress` 0–1, moving from the right side of a `w` × `h` box to the left */
export function burnEdge(w: number, h: number, progress: number, seed: number): BurnEdge {
  const front = w + REACH - (w + REACH * 2) * progress
  const at = (y: number) => front + noise(y * 0.055 + seed, front * 0.022) * 30 + noise(y * 0.2 + seed, front * 0.07) * 9 + noise(y * 0.7, front * 0.2 + seed) * 2.5
  const points: string[] = []
  for (let y = -2; y <= h + 2; y += 2) points.push(`${at(y).toFixed(1)} ${y}`)
  const line = `M${points.join('L')}`
  return { line, clip: `${line}L-20 ${h + 2}L-20 -2Z`, at }
}
