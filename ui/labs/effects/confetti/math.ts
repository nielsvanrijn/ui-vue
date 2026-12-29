/** x, y, z, w */
export type Quat = [number, number, number, number]
export type Vec = [number, number, number]
export type Random = () => number

export const TAU = Math.PI * 2
export const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Repeatable random numbers (mulberry32) */
export function randomFrom(seed: number): Random {
  let a = Math.imul(Math.floor(seed) ^ 0x9E3779B9, 0x85EBCA6B) >>> 0
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const between = (rnd: Random, a: number, b: number) => a + rnd() * (b - a)
/** Around 0, within ±1, mostly near the middle */
export const near = (rnd: Random) => (rnd() + rnd() + rnd()) / 1.5 - 1

export function multiply(out: Quat, a: Quat, b: Quat) {
  const [ax, ay, az, aw] = a
  const [bx, by, bz, bw] = b
  out[0] = aw * bx + ax * bw + ay * bz - az * by
  out[1] = aw * by - ax * bz + ay * bw + az * bx
  out[2] = aw * bz + ax * by - ay * bx + az * bw
  out[3] = aw * bw - ax * bx - ay * by - az * bz
  return out
}

export function around(out: Quat, x: number, y: number, z: number, angle: number) {
  const s = Math.sin(angle / 2)
  out[0] = x * s
  out[1] = y * s
  out[2] = z * s
  out[3] = Math.cos(angle / 2)
  return out
}

export function normalise(q: Quat) {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1
  for (let i = 0; i < 4; i++) q[i]! /= l
  return q
}

export function rotate(out: Vec, q: Quat, x: number, y: number, z: number) {
  const [a, b, c, w] = q
  const tx = 2 * (b * z - c * y)
  const ty = 2 * (c * x - a * z)
  const tz = 2 * (a * y - b * x)
  out[0] = x + w * tx + b * tz - c * ty
  out[1] = y + w * ty + c * tx - a * tz
  out[2] = z + w * tz + a * ty - b * tx
  return out
}

/** An even pick from all orientations */
export function anyTurn(rnd: Random): Quat {
  const u = rnd()
  const a = rnd() * TAU
  const b = rnd() * TAU
  return [Math.sqrt(1 - u) * Math.sin(a), Math.sqrt(1 - u) * Math.cos(a), Math.sqrt(u) * Math.sin(b), Math.sqrt(u) * Math.cos(b)]
}
