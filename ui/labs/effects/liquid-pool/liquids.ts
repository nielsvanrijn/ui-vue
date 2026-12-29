import { clamp, type Rgb } from './math'

export type LiquidName = 'mercury' | 'gold' | 'copper' | 'rose' | 'petrol' | 'lagoon' | 'violet' | 'emerald' | 'ember' | 'ink'

/** How a liquid mirrors its surroundings; colours are linear light */
export interface Metal {
  /** What the metal reflects when seen from straight above */
  base: Rgb
  /** Light from above and from below */
  upper: Rgb
  lower: Rgb
  /** Strength of an oil film on top, 0–1 */
  film: number
  /** Strength of the light it is seen in; lower keeps white text readable without dulling the metal round it */
  gain: number
}

export interface Liquid extends Metal {
  name: LiquidName
  label: string
  /** CSS background for a colour picker */
  swatch: string
  /** Colour of text and icons on it */
  ink: 'dark' | 'light'
}

const swatch = (light: string, mid: string, deep: string) => `radial-gradient(circle at 34% 26%, #fff 0 5%, ${light} 20%, ${mid} 52%, ${deep} 78%, ${mid} 100%)`

export const LIQUIDS: readonly Liquid[] = [
  { name: 'mercury', label: 'Mercury', swatch: swatch('#eef0f3', '#a9adb5', '#33363c'), ink: 'dark', base: [0.82, 0.84, 0.88], upper: [0.98, 1, 1.03], lower: [0.9, 0.96, 1.1], film: 0, gain: 1 },
  { name: 'gold', label: 'Gold', swatch: swatch('#ffe9a8', '#dba339', '#5b3407'), ink: 'dark', base: [1, 0.68, 0.23], upper: [1, 1, 0.98], lower: [1.1, 0.72, 0.4], film: 0, gain: 1 },
  { name: 'copper', label: 'Copper', swatch: swatch('#ffd2b4', '#cf7a4d', '#4a1a0c'), ink: 'dark', base: [0.96, 0.46, 0.25], upper: [1, 1.05, 1.08], lower: [1.15, 0.6, 0.42], film: 0, gain: 1 },
  { name: 'rose', label: 'Rose', swatch: swatch('#ffe3e3', '#e39aa2', '#5e2433'), ink: 'dark', base: [0.96, 0.55, 0.55], upper: [1, 1.04, 1.03], lower: [1.12, 0.62, 0.78], film: 0, gain: 1 },
  { name: 'petrol', label: 'Petrol', swatch: 'conic-gradient(from 210deg at 45% 45%, #15323b, #1f7f86, #6a4fa0, #b0507a, #a98a3c, #2c7a5c, #15323b)', ink: 'light', base: [0.3, 0.31, 0.34], upper: [1, 1, 1], lower: [0.75, 0.9, 1.2], film: 1, gain: 0.62 },
  { name: 'lagoon', label: 'Lagoon', swatch: swatch('#c9fff6', '#25b3c4', '#0a2f78'), ink: 'dark', base: [0.12, 0.62, 0.78], upper: [0.95, 1.18, 0.98], lower: [0.5, 0.52, 1.5], film: 0, gain: 1 },
  { name: 'violet', label: 'Violet', swatch: swatch('#e6d4ff', '#7c4de0', '#1d0f5c'), ink: 'light', base: [0.36, 0.16, 0.86], upper: [1.25, 0.95, 1], lower: [0.5, 0.6, 1.2], film: 0, gain: 0.6 },
  { name: 'emerald', label: 'Emerald', swatch: swatch('#cdfbd8', '#16935c', '#05332f'), ink: 'light', base: [0.05, 0.52, 0.25], upper: [1.6, 1.05, 0.8], lower: [0.5, 0.75, 1.3], film: 0, gain: 0.62 },
  { name: 'ember', label: 'Ember', swatch: swatch('#ffd0a0', '#de4a1c', '#4d0508'), ink: 'light', base: [0.9, 0.15, 0.04], upper: [1.1, 1.25, 0.8], lower: [0.95, 0.22, 0.5], film: 0, gain: 0.6 },
  { name: 'ink', label: 'Ink', swatch: swatch('#9aa3b5', '#23262e', '#050608'), ink: 'light', base: [0.085, 0.09, 0.11], upper: [1, 1, 1], lower: [0.7, 0.85, 1.3], film: 0, gain: 1 },
]

const linear = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
const coded = (v: number) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
export const light = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b

/** Resolves any CSS colour (vars, oklch, …) to 0–1 sRGB by painting it */
export function resolve(host: Element, css: string): Rgb | undefined {
  const probe = document.createElement('span')
  probe.hidden = true
  probe.style.color = css
  if (!probe.style.color) return undefined
  host.append(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  const cv = document.createElement('canvas')
  cv.width = cv.height = 1
  const ctx = cv.getContext('2d', { willReadFrequently: true })
  if (!ctx) return undefined
  ctx.fillStyle = computed
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
  return a ? [r! / 255, g! / 255, b! / 255] : undefined
}

/** A liquid from one CSS colour, or from two: the first where light comes from above, the second from below */
export function liquidFrom(host: Element, colors: string[]): Omit<Liquid, 'name' | 'label' | 'swatch'> | undefined {
  const [a, b = a] = colors.map(c => resolve(host, c)?.map(linear) as Rgb | undefined)
  if (!a || !b) return undefined
  const base = a.map((v, i) => clamp((v + b[i]!) / 2, 0.03, 1)) as Rgb
  const towards = (c: Rgb) => base.map((v, i) => clamp(Math.max(c[i]!, 0.02) / v, 0.15, 3)) as Rgb
  const same = a === b
  return {
    base,
    upper: same ? [1.05, 1.05, 1.05] : towards(a),
    lower: same ? base.map(v => 0.55 + 0.6 * v / Math.max(...base)) as Rgb : towards(b),
    film: 0,
    gain: light(base) > 0.24 ? 1 : 0.62,
    ink: light(base) > 0.24 ? 'dark' : 'light',
  }
}

/** Metal as a CSS gradient, for where WebGL is missing; as calm as the ground under text needs it */
export function plain(m: Metal, ink: 'dark' | 'light') {
  const shade = (k: number, tint: Rgb, white = 0) => {
    const c = m.base.map((v, i) => clamp(v * tint[i]! * k + white, 0, 1)) as Rgb
    const y = light(c)
    const fit = ink === 'dark' ? Math.max(y, 0.26) : Math.min(y, 0.15)
    const out = c.map(v => ink === 'dark' ? v + (fit - y) : v * fit / Math.max(y, 1e-4))
    return `rgb(${out.map(v => Math.round(coded(clamp(v)) * 255)).join(' ')})`
  }
  return `linear-gradient(168deg, ${shade(0.9, m.upper, 0.1)}, ${shade(0.75, m.upper)} 34%, ${shade(0.3, m.lower)} 52%, ${shade(0.6, m.upper)} 58%, ${shade(0.8, m.upper, 0.06)} 78%, ${shade(0.35, m.lower)})`
}
