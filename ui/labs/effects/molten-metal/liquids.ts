export type Rgb = [number, number, number]

/** What a liquid mirrors its surroundings with */
export interface Metal {
  /** Colour of what it mirrors from above and from below, 0–1 linear */
  high: Rgb
  low: Rgb
  /** Oil film on top, whose hue shifts with the angle, 0–1 */
  film: number
  /** 1 mirrors the lamp in the middle and takes dark text; 0 mirrors the dark of the room and takes light text */
  bright: number
}

export interface Liquid {
  name: LiquidName
  label: string
  /** CSS background for a colour dot */
  swatch: string
  high: string
  low: string
  film?: number
  /** Colour of text on it */
  ink: string
  bright: boolean
}

export type LiquidName = 'mercury' | 'gold' | 'copper' | 'rose' | 'petrol' | 'lagoon' | 'violet' | 'emerald' | 'ember' | 'ink'

const swatch = (light: string, mid: string, deep: string) => `linear-gradient(170deg, ${light} 12%, ${mid} 48%, ${deep} 62%, ${mid} 92%)`

export const LIQUIDS: Liquid[] = [
  { name: 'mercury', label: 'Mercury', high: '#eef1f4', low: '#c3ccd8', ink: '#0d0f12', bright: true, swatch: swatch('#fafbfc', '#b9bfc7', '#4b5058') },
  { name: 'gold', label: 'Gold', high: '#ffdc8a', low: '#e8a03c', ink: '#1c1100', bright: true, swatch: swatch('#fff0c2', '#e6b450', '#6e4310') },
  { name: 'copper', label: 'Copper', high: '#ffb48c', low: '#d9683c', ink: '#1f0a02', bright: true, swatch: swatch('#ffd9c2', '#e08a5c', '#6a2a12') },
  { name: 'rose', label: 'Rose', high: '#ffc6cb', low: '#e58aa4', ink: '#220a11', bright: true, swatch: swatch('#ffe6e6', '#eba6b2', '#70364a') },
  { name: 'petrol', label: 'Petrol', high: '#7fc0c4', low: '#4f7fa0', film: 1, ink: '#ffffff', bright: false, swatch: 'linear-gradient(160deg, #d9b45c 8%, #b0508f 32%, #35407e 52%, #1f7f86 74%, #6fae6a 96%)' },
  { name: 'lagoon', label: 'Lagoon', high: '#7df0e2', low: '#2f8df0', ink: '#00161c', bright: true, swatch: swatch('#c9fff4', '#45c6dc', '#0f4a94') },
  { name: 'violet', label: 'Violet', high: '#b79bff', low: '#7a3df0', ink: '#ffffff', bright: false, swatch: swatch('#dccfff', '#7d55e0', '#2a1064') },
  { name: 'emerald', label: 'Emerald', high: '#6fe8ae', low: '#0f9a72', ink: '#ffffff', bright: false, swatch: swatch('#bff7da', '#1fa876', '#04382c') },
  { name: 'ember', label: 'Ember', high: '#ff9a4d', low: '#e0241c', ink: '#ffffff', bright: false, swatch: swatch('#ffc98f', '#e2481f', '#560808') },
  { name: 'ink', label: 'Ink', high: '#8b93a6', low: '#4a5168', ink: '#ffffff', bright: false, swatch: swatch('#a9b0bf', '#2b2f3a', '#07080b') },
]

const linear = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
const light = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b

/** Resolves any CSS colour (vars, oklch, …) to linear RGB by painting it */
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
  return a ? [linear(r! / 255), linear(g! / 255), linear(b! / 255)] : undefined
}

/** The metal for a named liquid, one colour of your own or two of them, and the colour of text on it */
export function metalOf(host: Element, name: LiquidName, color?: string, colors?: string[]): { metal: Metal, ink: string } {
  const own = colors?.length ? colors : color ? [color] : []
  const [high, low] = own.map(c => resolve(host, c)).filter(c => !!c)
  if (high) {
    const under = low ?? high.map(v => v * 0.6) as Rgb
    const bright = (light(high) + light(under)) / 2 > 0.3
    // A dark colour still has to mirror enough to read as metal
    const lift = Math.max(1, 0.3 / Math.max(...high))
    return {
      metal: { high: high.map(v => v * lift) as Rgb, low: under.map(v => v * lift) as Rgb, film: 0, bright: bright ? 1 : 0 },
      ink: bright ? '#0c0c0e' : '#ffffff',
    }
  }
  const found = LIQUIDS.find(l => l.name === name) ?? LIQUIDS[0]!
  return {
    metal: { high: resolve(host, found.high)!, low: resolve(host, found.low)!, film: found.film ?? 0, bright: found.bright ? 1 : 0 },
    ink: found.ink,
  }
}

export const isDark = (page: Rgb) => light(page) < 0.2

const mix = (a: number, b: number, t: number) => a + (b - a) * t

export const blend = (a: Metal, b: Metal, t: number): Metal => ({
  high: a.high.map((v, i) => mix(v, b.high[i]!, t)) as Rgb,
  low: a.low.map((v, i) => mix(v, b.low[i]!, t)) as Rgb,
  film: mix(a.film, b.film, t),
  bright: mix(a.bright, b.bright, t),
})
