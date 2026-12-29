import { clamp, lerp, type Rgb } from './math'

export type LiquidName = 'mercury' | 'gold' | 'copper' | 'rose' | 'petrol' | 'lagoon' | 'violet' | 'emerald' | 'ember' | 'ink'

export interface Liquid {
  name: LiquidName
  label: string
  /** Colour of the metal in the upper and in the lower light */
  tint: [string, string]
  /** Light straight above, 0–1: what the flat middle of the metal mirrors */
  sky: number
  /** Strength of an oil film on it, 0–1 */
  oil?: number
  /** Whether the label on it is dark or light */
  ink: 'dark' | 'light'
  /** CSS background for a colour picker */
  swatch: string
}

const swatch = (light: string, mid: string, deep: string) =>
  `linear-gradient(160deg, ${light} 8%, ${mid} 38%, ${deep} 56%, ${mid} 74%, ${light} 100%)`

export const LIQUIDS: readonly Liquid[] = [
  { name: 'mercury', label: 'Mercury', tint: ['#f1f4fa', '#ccd5e4'], sky: 0.6, ink: 'dark', swatch: swatch('#ffffff', '#c3cad5', '#5d6470') },
  { name: 'gold', label: 'Gold', tint: ['#ffd07c', '#f0962c'], sky: 0.66, ink: 'dark', swatch: swatch('#fff0c2', '#eab756', '#8a5615') },
  { name: 'copper', label: 'Copper', tint: ['#ffb08a', '#dd6231'], sky: 0.74, ink: 'dark', swatch: swatch('#ffdcc8', '#e08a5f', '#7c3517') },
  { name: 'rose', label: 'Rose', tint: ['#ffc8c4', '#ec8a9e'], sky: 0.68, ink: 'dark', swatch: swatch('#fff0ee', '#eeb0b1', '#97505c') },
  { name: 'petrol', label: 'Petrol', tint: ['#b9c4ff', '#8fe0d0'], sky: 0.2, oil: 1, ink: 'light', swatch: 'linear-gradient(150deg, #6fd8c4 4%, #3f63c8 34%, #251a52 54%, #a8489a 76%, #e2b45c 100%)' },
  { name: 'lagoon', label: 'Lagoon', tint: ['#4be3e6', '#2a78f5'], sky: 0.3, ink: 'light', swatch: swatch('#9af4ee', '#1f8fd6', '#0b2f7a') },
  { name: 'violet', label: 'Violet', tint: ['#c3a0ff', '#7c3df0'], sky: 0.34, ink: 'light', swatch: swatch('#e3d2ff', '#8a55ec', '#33127c') },
  { name: 'emerald', label: 'Emerald', tint: ['#5cecb0', '#0c9c78'], sky: 0.25, ink: 'light', swatch: swatch('#b0f7d6', '#1aa478', '#054433') },
  { name: 'ember', label: 'Ember', tint: ['#ff7a35', '#e6141c'], sky: 0.38, ink: 'light', swatch: swatch('#ffcf8f', '#e4532a', '#6a0d10') },
  { name: 'ink', label: 'Ink', tint: ['#b4bdd0', '#6d7890'], sky: 0.045, ink: 'light', swatch: swatch('#aeb6c6', '#3a3f4b', '#08090c') },
]

/** A liquid as the shader takes it, in linear light */
export interface Look { up: Rgb, low: Rgb, bed: Rgb, sky: number, oil: number }

const linear = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
const lightOf = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b

const hex = (css: string): Rgb => [1, 3, 5].map(i => parseInt(css.slice(i, i + 2), 16) / 255) as Rgb

function lookOf(up: Rgb, low: Rgb, sky: number, oil: number, ink: 'dark' | 'light'): Look {
  const a = up.map(linear) as Rgb
  const b = low.map(linear) as Rgb
  const mix = a.map((v, i) => (v + b[i]!) / 2) as Rgb
  // The dish under the metal is calm and keeps the label readable while the metal is away
  const level = (ink === 'dark' ? 0.265 : 0.055) / Math.max(lightOf(mix), 0.02)
  return { up: a, low: b, bed: mix.map(v => Math.min(1, v * level)) as Rgb, sky, oil }
}

export interface Dressed { look: Look, ink: 'dark' | 'light' }

const known = new Map<LiquidName, Dressed>()

export function dress(name: LiquidName): Dressed {
  let made = known.get(name)
  if (!made) {
    const l = LIQUIDS.find(x => x.name === name) ?? LIQUIDS[0]!
    made = { look: lookOf(hex(l.tint[0]), hex(l.tint[1]), l.sky, l.oil ?? 0, l.ink), ink: l.ink }
    known.set(name, made)
  }
  return made
}

/** A liquid from one or two colours of your own */
export function dressIn(up: Rgb, low?: Rgb): Dressed {
  const under = low ?? up.map(v => v * 0.82) as Rgb
  const level = (lightOf(up.map(linear) as Rgb) + lightOf(under.map(linear) as Rgb)) / 2
  const ink = level > 0.36 ? 'dark' : 'light'
  // A metal needs some light of its own to show its reflections, even in a dark colour
  const lift = clamp(0.45 - Math.max(...up), 0, 0.4)
  const lit = (c: Rgb) => c.map(v => v + (1 - v) * lift) as Rgb
  const sky = ink === 'dark' ? clamp(0.34 / level, 0.46, 0.85) : clamp(0.075 / Math.max(level, 0.05), 0.06, 0.4)
  return { look: lookOf(lit(up), lit(under), sky, 0, ink), ink }
}

export function blend(a: Look, b: Look, t: number): Look {
  const mix = (x: Rgb, y: Rgb) => x.map((v, i) => lerp(v, y[i]!, t)) as Rgb
  return { up: mix(a.up, b.up), low: mix(a.low, b.low), bed: mix(a.bed, b.bed), sky: lerp(a.sky, b.sky, t), oil: lerp(a.oil, b.oil, t) }
}

/** Resolves any CSS colour (vars, oklch, …) to 0–1 RGB by painting it */
export function resolve(host: Element, css: string): Rgb | undefined {
  const probe = document.createElement('span')
  probe.hidden = true
  probe.style.color = css
  if (!probe.style.color) return undefined
  // Outside the wrapper, whose own rules colour what is in it
  const place = host.parentElement ?? host
  place.append(probe)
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

export function isDark(host: Element) {
  if (!getComputedStyle(host).getPropertyValue('--ui-bg').trim()) return matchMedia('(prefers-color-scheme: dark)').matches
  const bg = resolve(host, 'var(--ui-bg)')
  return !!bg && lightOf(bg) < 0.5
}

const css = (c: Rgb, k = 1) => `rgb(${c.map(v => Math.round(255 * clamp(v * k) ** (1 / 2.2))).join(' ')})`

/** The metal as a CSS background, until the canvas is there and where WebGL2 is not */
export function plainOf({ look, ink }: Dressed) {
  const { up, low, bed, sky } = look
  const pane = css(ink === 'dark' ? up : bed, ink === 'dark' ? Math.max(sky, 0.5) : 2.4)
  const beam = css(bed, ink === 'dark' ? 1.05 : 0.7)
  return `linear-gradient(174deg, ${css(up, 0.95)} 0, ${css(up, 0.7)} 7%, ${pane} 12%, ${pane} 44%, ${beam} 60%, ${beam} 74%, ${pane} 93%, ${css(low, 0.8)} 100%)`
}
