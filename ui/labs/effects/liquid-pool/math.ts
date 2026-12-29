export type Rgb = [number, number, number]
export type Random = () => number

export const TAU = Math.PI * 2
export const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Repeatable random numbers */
export function randomFrom(seed: number): Random {
  let a = Math.imul(Math.floor(seed) + 977, 0x9E3779B1) >>> 0
  return () => {
    a = (a + 0x9E3779B9) | 0
    let t = Math.imul(a ^ (a >>> 16), 0x21F0AAAD)
    t = Math.imul(t ^ (t >>> 15), 0x735A2D97)
    return ((t ^ (t >>> 15)) >>> 0) / 4294967296
  }
}
