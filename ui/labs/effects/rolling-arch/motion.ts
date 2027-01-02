export const BALL = 0.81
/** Radius of the way the ball's middle takes round the arch */
export const PATH = 3

/** Seconds and the way travelled from the top, for one round: fast up, slow over the top, faster and faster down */
const KEYS: [number, number][] = [
  [0, -7.1], [0.11, -5.9], [0.25, -4.43], [0.41, -3.3], [0.575, -2.56], [0.74, -1.82], [0.9, -1.23],
  [1.07, -0.59], [1.23, -0.1], [1.4, 0.35], [1.56, 1.13], [1.72, 2.76], [1.89, 5.1], [1.96, 6.3],
]
export const ROUND = 2.05
/** Seconds a picture is exposed, for the blur of movement */
export const SHUTTER = 0.018

/** Middle in the plane of the arch, and turn */
export type Ball = [number, number, number]

/** How far the ball is from the top after `t` seconds of a round; smooth through the keys */
export function wayAt(t: number) {
  const last = KEYS.length - 1
  if (t >= KEYS[last]![0]) return KEYS[last]![1]
  const i = Math.max(0, KEYS.findIndex(k => k[0] > t) - 1)
  const slope = (j: number) => (KEYS[j + 1]![1] - KEYS[j]![1]) / (KEYS[j + 1]![0] - KEYS[j]![0])
  const tangent = (j: number) => {
    if (j === 0) return slope(0)
    if (j === last) return slope(last - 1)
    const a = slope(j - 1), b = slope(j)
    return (2 * a * b) / (a + b)
  }
  const [t0, a] = KEYS[i]!, [t1, b] = KEYS[i + 1]!
  const w = t1 - t0, u = Math.max(0, (t - t0) / w), v = 1 - u
  return v * v * (1 + 2 * u) * a + u * v * v * w * tangent(i) + u * u * (3 - 2 * u) * b - u * u * v * w * tangent(i + 1)
}

export function ballAt(way: number): Ball {
  const bend = (PATH * Math.PI) / 2
  const turn = 1.55 - (way - 0.3) / BALL
  if (Math.abs(way) > bend) return [Math.sign(way) * PATH, bend - Math.abs(way), turn]
  return [PATH * Math.sin(way / PATH), PATH * Math.cos(way / PATH), turn]
}
