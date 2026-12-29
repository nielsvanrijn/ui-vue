/** A colour as 0–255 channels */
export type Bytes = [number, number, number]

const toLinear = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
const toByte = (v: number) => Math.round(255 * Math.min(Math.max(v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055, 0), 1))

/**
 * `oklch(from <colour> …)` in plain maths: browsers before Chrome 122 and Safari 18 lack it or read `l` on another scale.
 * `l` and `c` map the colour's lightness (0–1) and chroma; `turn` is added to the hue in degrees.
 */
export function shade([r, g, b]: Bytes, l: (l: number) => number, c: (c: number) => number, turn = 0): Bytes {
  const [R, G, B] = [toLinear(r), toLinear(g), toLinear(b)]
  const L = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const M = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const S = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  const A = 1.9779984951 * L - 2.428592205 * M + 0.4505937099 * S
  const Z = 0.0259040371 * L + 0.7827717662 * M - 0.808675766 * S
  const light = Math.min(Math.max(l(0.2104542553 * L + 0.793617785 * M - 0.0040720468 * S), 0), 1)
  const chroma = Math.max(c(Math.hypot(A, Z)), 0)
  const hue = Math.atan2(Z, A) + turn * Math.PI / 180
  const [a, z] = [chroma * Math.cos(hue), chroma * Math.sin(hue)]
  const p = (light + 0.3963377774 * a + 0.2158037573 * z) ** 3
  const q = (light - 0.1055613458 * a - 0.0638541728 * z) ** 3
  const s = (light - 0.0894841775 * a - 1.291485548 * z) ** 3
  return [
    toByte(4.0767416621 * p - 3.3077115913 * q + 0.2309699292 * s),
    toByte(-1.2684380046 * p + 2.6097574011 * q - 0.3413193965 * s),
    toByte(-0.0041960863 * p - 0.7034186147 * q + 1.7076147010 * s),
  ]
}
