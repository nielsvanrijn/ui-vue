type Rgb = [number, number, number]

/** Width of the colour strip in texels */
export const STRIP = 512

let probe: CanvasRenderingContext2D | null = null

/** Any CSS colour as sRGB from 0 to 255 */
function parse(css: string): Rgb {
  probe ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
  if (!probe) return [128, 128, 128]
  probe.fillStyle = '#808080'
  probe.fillStyle = css
  probe.fillRect(0, 0, 1, 1)
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data
  return [r!, g!, b!]
}

const toLinear = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
const toGamma = (v: number) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055

function toOklab([r, g, b]: Rgb): Rgb {
  const [x, y, z] = [toLinear(r / 255), toLinear(g / 255), toLinear(b / 255)]
  const l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z)
  const m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z)
  const s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}

function fromOklab([L, a, b]: Rgb): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map(v => toGamma(Math.min(1, Math.max(0, v))) * 255) as Rgb
}

/** The colours as one closed strip, the last running back into the first. Mixed in OKLab, so that no grey appears halfway */
export function createStrip(colors: string[]): Float32Array {
  const list = (colors.length ? colors : ['#808080']).map(c => toOklab(parse(c)))
  const strip = new Float32Array(STRIP * 4)
  for (let i = 0; i < STRIP; i++) {
    const at = (i / STRIP) * list.length
    const k = Math.floor(at)
    const part = at - k
    const mix = part * part * (3 - 2 * part)
    const a = list[k]!
    const b = list[(k + 1) % list.length]!
    strip.set([...fromOklab(a.map((v, j) => v + (b[j]! - v) * mix) as Rgb), 255], i * 4)
  }
  return strip
}
