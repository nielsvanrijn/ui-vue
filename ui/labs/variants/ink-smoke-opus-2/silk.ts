import { clamp, mix, TAU, type Rgb } from './host'

const LUT = 1024
/** Density at the top of the lookup table */
const RANGE = 5
/** Most samples a frame may spend; denser sheets are sampled a little coarser instead */
const BUDGET = 320000

/** How far depth shifts a point on screen, which is what makes a turned sheet overlap itself */
export const LEAN_X = 0.42
export const LEAN_Y = -0.3

/**
 * A sheet of ink, thin as smoke, as a grid of points in space. Its ink is fixed per patch, so it turns
 * faint where the flow stretches it and dark where it folds or is seen edge-on.
 */
export class Sheet {
  readonly x: Float32Array
  readonly y: Float32Array
  readonly z: Float32Array
  /** Ink per px² at rest */
  readonly ink: Float32Array
  /** Time each point was let go, or a spare value per point */
  readonly born: Float32Array
  /** First row and number of rows in use; ribbons reuse their oldest rows */
  first = 0
  count: number

  constructor(readonly rows: number, readonly cols: number, readonly closed = false) {
    const n = rows * cols
    this.x = new Float32Array(n)
    this.y = new Float32Array(n)
    this.z = new Float32Array(n)
    this.ink = new Float32Array(n)
    this.born = new Float32Array(n)
    this.count = rows
  }
}

/** Collects the density of all sheets and turns it into a picture */
export class Film {
  private density: Float32Array
  private soft: Float32Array
  private img: ImageData
  private px: Uint32Array
  private readonly bw: number
  private readonly bh: number
  private readonly k: number
  private lut = new Uint32Array(LUT)
  private lutKey = ''
  private x0 = 0
  private y0 = 0
  private x1 = 0
  private y1 = 0
  private spent = 0
  private coarse = 1
  readonly canvas = document.createElement('canvas')

  constructor(readonly w: number, readonly h: number, readonly dpr: number) {
    this.k = Math.min(dpr, 1.5, Math.sqrt(420000 / (w * h)))
    this.bw = Math.ceil(w * this.k)
    this.bh = Math.ceil(h * this.k)
    this.canvas.width = this.bw
    this.canvas.height = this.bh
    this.density = new Float32Array(this.bw * this.bh)
    this.soft = new Float32Array(this.bw * this.bh)
    this.img = new ImageData(this.bw, this.bh)
    this.px = new Uint32Array(this.img.data.buffer)
    this.reset()
  }

  private reset() {
    this.x0 = this.bw
    this.y0 = this.bh
    this.x1 = this.y1 = -1
  }

  /** Spreads the ink of every patch evenly over the area it covers now; `area` is that of a patch at rest */
  add(s: Sheet, area: number) {
    const { x, y, z, ink, cols, rows } = s
    const { k, density, bw, bh, coarse } = this
    const across = s.closed ? cols : cols - 1
    const maxX = bw - 1.01
    const maxY = bh - 1.01
    let { x0, y0, x1, y1 } = this
    let spent = 0
    for (let r = 0; r < s.count - 1; r++) {
      const a = ((s.first + r) % rows) * cols
      const b = ((s.first + r + 1) % rows) * cols
      for (let c = 0; c < across; c++) {
        const d = c + 1 === cols ? 0 : c + 1
        const p = a + c
        const q = a + d
        const u = b + c
        const v = b + d
        const m = ink[p]! + ink[q]! + ink[u]! + ink[v]!
        if (m < 0.004) continue
        const px = (x[p]! + z[p]! * LEAN_X) * k
        const py = (y[p]! + z[p]! * LEAN_Y) * k
        const qx = (x[q]! + z[q]! * LEAN_X) * k
        const qy = (y[q]! + z[q]! * LEAN_Y) * k
        const ux = (x[u]! + z[u]! * LEAN_X) * k
        const uy = (y[u]! + z[u]! * LEAN_Y) * k
        const vx = (x[v]! + z[v]! * LEAN_X) * k
        const vy = (y[v]! + z[v]! * LEAN_Y) * k
        const wide = Math.max(Math.abs(qx - px), Math.abs(qy - py), Math.abs(vx - ux), Math.abs(vy - uy))
        const long = Math.max(Math.abs(ux - px), Math.abs(uy - py), Math.abs(vx - qx), Math.abs(vy - qy))
        const nu = Math.min(24, Math.ceil(wide * coarse + 0.2))
        const nv = Math.min(24, Math.ceil(long * coarse + 0.2))
        const each = m * 0.25 * area * k * k / (nu * nv)
        spent += nu * nv
        for (let j = 0; j < nv; j++) {
          const t = (j + 0.5) / nv
          let sx = px + (ux - px) * t
          let sy = py + (uy - py) * t
          const dx = (qx + (vx - qx) * t - sx) / nu
          const dy = (qy + (vy - qy) * t - sy) / nu
          sx += dx * 0.5
          sy += dy * 0.5
          for (let i = 0; i < nu; i++, sx += dx, sy += dy) {
            if (sx < 0 || sy < 0 || sx > maxX || sy > maxY) continue
            const xi = sx | 0
            const yi = sy | 0
            const fx = sx - xi
            const fy = sy - yi
            const o = yi * bw + xi
            const lo = each * (1 - fy)
            const hi = each * fy
            density[o] = density[o]! + lo * (1 - fx)
            density[o + 1] = density[o + 1]! + lo * fx
            density[o + bw] = density[o + bw]! + hi * (1 - fx)
            density[o + bw + 1] = density[o + bw + 1]! + hi * fx
            if (xi < x0) x0 = xi
            if (xi > x1) x1 = xi
            if (yi < y0) y0 = yi
            if (yi > y1) y1 = yi
          }
        }
      }
    }
    this.x0 = x0
    this.y0 = y0
    this.x1 = x1
    this.y1 = y1
    this.spent += spent
  }

  /** Thin silk is mid grey and see-through, folds run to the full ink colour and beyond */
  private tone(ink: Rgb, dark: boolean) {
    const key = `${ink.r},${ink.g},${ink.b},${dark}`
    if (key === this.lutKey) return
    this.lutKey = key
    const white = { r: 255, g: 255, b: 255 }
    const black = { r: 0, g: 0, b: 0 }
    const thin = dark ? mix(ink, black, 0.22) : mix(ink, white, 0.26)
    const deep = dark ? mix(ink, white, 0.85) : mix(ink, black, 0.35)
    for (let i = 0; i < LUT; i++) {
      const d = i / (LUT - 1) * RANGE
      const c = mix(thin, deep, 1 - Math.exp(-d * 0.9))
      const a = 1 - Math.exp(-d * (dark ? 0.95 : 1.15))
      this.lut[i] = ((Math.round(a * 255) << 24) | ((c.b | 0) << 16) | ((c.g | 0) << 8) | (c.r | 0)) >>> 0
    }
  }

  /** A one-pixel blur that hides the sampling pattern of flat sheets */
  private smoothen(x0: number, y0: number, x1: number, y1: number) {
    const { density, soft, bw } = this
    for (let y = y0; y <= y1; y++) {
      for (let x = x0, o = y * bw + x0; x <= x1; x++, o++) soft[o] = density[o - 1]! + 2 * density[o]! + density[o + 1]!
    }
    density.fill(0, Math.max(0, (y0 - 1) * bw), (y1 + 2) * bw)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0, o = y * bw + x0; x <= x1; x++, o++) {
        const v = soft[o]! * 0.0625
        if (!v) continue
        density[o - bw] = density[o - bw]! + v
        density[o] = density[o]! + 2 * v
        density[o + bw] = density[o + bw]! + v
      }
    }
    soft.fill(0, y0 * bw, (y1 + 1) * bw)
  }

  /** Draws what was collected and starts the next frame */
  show(ctx: CanvasRenderingContext2D, ink: Rgb, dark: boolean) {
    this.tone(ink, dark)
    const { density, px, lut, bw, bh, k } = this
    const g = this.canvas.getContext('2d')!
    g.clearRect(0, 0, bw, bh)
    const x0 = Math.max(1, this.x0 - 1)
    const y0 = Math.max(1, this.y0 - 1)
    const x1 = Math.min(bw - 2, this.x1 + 2)
    const y1 = Math.min(bh - 2, this.y1 + 2)
    if (this.x1 >= 0 && x1 >= x0 && y1 >= y0) {
      this.smoothen(x0, y0, x1, y1)
      const rim = 22 * k
      const per = (LUT - 1) / RANGE
      for (let y = y0; y <= y1; y++) {
        const ey = Math.min(1, y / rim, (bh - 1 - y) / rim)
        for (let x = x0, o = y * bw + x0; x <= x1; x++, o++) {
          const d = density[o]!
          if (!d) {
            px[o] = 0
            continue
          }
          // Ink thins out towards the canvas edge, so nothing looks cut off
          const e = Math.min(ey, x / rim, (bw - 1 - x) / rim)
          px[o] = lut[Math.min(LUT - 1, (d * (e < 1 ? e * e : 1) * per) | 0)]!
        }
      }
      density.fill(0)
      g.putImageData(this.img, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1)
      ctx.drawImage(this.canvas, 0, 0, bw / k, bh / k)
    }
    this.coarse = clamp(Math.sqrt(BUDGET / Math.max(1, this.spent)) * this.coarse, 0.45, 1.2)
    this.spent = 0
    this.reset()
  }
}

/** Velocity at the last point asked for */
export const wind = { x: 0, y: 0, z: 0 }

/**
 * Two layers of steady 3D eddies made of sines (an Arnold–Beltrami–Childress flow). It never squeezes the
 * air, but keeps stretching and folding whatever it carries.
 */
export function eddies(x: number, y: number, z: number, t: number, seed: number, big: number, small: number) {
  let k = 0.027
  let a = x * k + seed
  let b = y * k + t * 0.35
  let c = z * k + seed * 1.7 + t * 0.2
  const sa = Math.sin(a)
  const ca = Math.cos(a)
  const sb = Math.sin(b)
  const cb = Math.cos(b)
  const sc = Math.sin(c)
  const cc = Math.cos(c)
  wind.x = big * (sc + cb)
  wind.y = big * (sa + cc)
  wind.z = big * (sb + ca)
  if (!small) return
  k = 0.066
  a = (x * 0.8 + y * 0.6) * k + seed * 2.1 - t * 0.5
  b = (y * 0.8 - x * 0.6) * k + seed
  c = z * k + t * 0.4
  const u = small * (Math.sin(c) + Math.cos(b))
  const v = small * (Math.sin(a) + Math.cos(c))
  wind.x += u * 0.8 - v * 0.6
  wind.y += u * 0.6 + v * 0.8
  wind.z += small * (Math.sin(b) + Math.cos(a))
}

export const circle = (i: number, n: number) => i / n * TAU
