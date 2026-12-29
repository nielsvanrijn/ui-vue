export type Random = () => number

export const TAU = Math.PI * 2
export const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const between = (rnd: Random, a: number, b: number) => a + rnd() * (b - a)

/** Repeatable random numbers */
export function randomFrom(seed: number): Random {
  let a = Math.imul(Math.floor(seed) ^ 0x51ED270B, 0x85EBCA6B) >>> 0
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
