export interface Rgb { r: number, g: number, b: number }

/** Four tones as RGB 0–1: the bright foot of the light, its middle, its top and the thin lower fringe */
export type Inks = Float32Array

const TAU = Math.PI * 2
const linear = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
const gamma = (v: number) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055

/** Lightness, chroma and hue (radians) in OKLCH */
function toLch({ r, g, b }: Rgb): [number, number, number] {
  const [lr, lg, lb] = [linear(r / 255), linear(g / 255), linear(b / 255)]
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const c = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(a, c), Math.atan2(c, a)]
}

function fromLch(l: number, c: number, h: number): number[] {
  const a = c * Math.cos(h)
  const b = c * Math.sin(h)
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
    -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
    -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
  ].map(v => gamma(Math.min(1, Math.max(0, v))))
}

const VIOLET = 290 / 360 * TAU

/**
 * The tones for one colour. The hue moves towards violet with height, the short way round, so any colour
 * ends in a neighbour of its own. On light they are the colours white paper takes on under one layer.
 */
export function inksFrom(color: Rgb, dark: boolean): Inks {
  const [l, c, h] = toLch(color)
  let turn = ((VIOLET - h) % TAU + TAU * 1.5) % TAU - Math.PI
  // Violet itself goes on to pink
  if (Math.abs(turn) < 0.5) turn = 0.7
  const strong = Math.min(1, c / 0.12)
  const tones: [number, number, number][] = dark
    ? [[Math.max(0.72, l), c, 0], [0.74, 0.14 * strong, 0.16], [0.58, 0.2 * strong, 1], [0.74, 0.17 * strong, 1.4]]
    : [[0.87, 0.125 * strong, 0.06], [0.88, 0.085 * strong, 0.3], [0.79, 0.12 * strong, 1.1], [0.86, 0.09 * strong, 1.4]]
  return new Float32Array(tones.flatMap(([tl, tc, by]) => fromLch(tl, tc, h + turn * by)))
}

/** Resolves any CSS colour (vars, oklch, …) to RGB by painting it */
export function resolve(host: Element, css: string): Rgb | undefined {
  const probe = document.createElement('span')
  probe.style.color = css
  probe.style.display = 'none'
  host.appendChild(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!c || !computed) return undefined
  c.fillStyle = computed
  c.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data
  return a ? { r: r!, g: g!, b: b! } : undefined
}

export function isDark(host: Element) {
  const bg = getComputedStyle(host).getPropertyValue('--ui-bg').trim() ? resolve(host, 'var(--ui-bg)') : undefined
  return bg ? 0.2126 * bg.r + 0.7152 * bg.g + 0.0722 * bg.b < 128 : matchMedia('(prefers-color-scheme: dark)').matches
}
