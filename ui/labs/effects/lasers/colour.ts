type Rgb = [number, number, number]

export interface Tones {
  dark: boolean
  /** The laser's colour in the halo */
  halo: (alpha: number) => string
  /** The near-white middle of the beam */
  core: (alpha: number) => string
  /** Specks of dust that catch the light */
  speck: string
}

export const WARM = '#ffb84e'

const linear = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
const gamma = (v: number) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055

/** sRGB (0–1) to OKLCH, with the hue in degrees */
function lch([r, g, b]: Rgb) {
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)]
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const c = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(a, c), h: (Math.atan2(c, a) * 180 / Math.PI + 360) % 360 }
}

/** OKLCH to sRGB, giving up chroma until it fits */
function rgb(l: number, c: number, h: number): Rgb {
  for (;; c -= 0.004) {
    const a = Math.max(0, c) * Math.cos(h * Math.PI / 180)
    const b = Math.max(0, c) * Math.sin(h * Math.PI / 180)
    const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
    const out: Rgb = [
      4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
      -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
      -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
    ]
    if (c <= 0 || out.every(v => v > -0.001 && v < 1.001)) return out.map(v => gamma(Math.min(1, Math.max(0, v)))) as Rgb
  }
}

/** Resolves any CSS colour (vars, oklch, …) by painting it */
function resolve(host: Element, css: string): Rgb | undefined {
  const probe = document.createElement('span')
  probe.hidden = true
  probe.style.color = css
  if (!probe.style.color) return undefined
  host.append(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return undefined
  ctx.fillStyle = computed
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
  return a ? [r! / 255, g! / 255, b! / 255] : undefined
}

const css = (c: Rgb, alpha = 1) => `rgba(${c.map(v => Math.round(v * 255)).join(',')},${alpha.toFixed(4)})`

/** The tones of a laser on the current page: glowing on dark, deeper and purer on light so it stays readable */
export function tones(host: Element, color: string): Tones {
  const page = resolve(host, 'var(--ui-bg, Canvas)') ?? [1, 1, 1]
  const dark = lch(page).l < 0.6
  const { l, c, h } = lch(resolve(host, color) ?? resolve(host, WARM)!)
  if (dark) {
    const halo = rgb(Math.max(l, 0.62), c, h)
    const core = halo.map(v => 1 - (1 - v) * 0.18) as Rgb
    return { dark, halo: alpha => css(halo, alpha), core: alpha => css(core, alpha), speck: css(core) }
  }
  const deep = Math.min(l, 0.72)
  // Yellow turns olive when it darkens, so it leans to orange
  const hue = h > 55 && h < 112 ? h - (l - deep) * 95 : h
  const halo = rgb(deep, c < 0.03 ? c : Math.max(c, 0.12) * 1.25, hue)
  const core = halo.map(v => 1 - (1 - v) * 0.12) as Rgb
  return { dark, halo: alpha => css(halo, alpha), core: alpha => css(core, alpha), speck: css(rgb(deep - 0.08, c < 0.03 ? c : 0.3, hue)) }
}
