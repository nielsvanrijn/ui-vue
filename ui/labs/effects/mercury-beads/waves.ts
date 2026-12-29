import { clamp } from './math'

export const COLUMNS = 96
export const ROWS = 64

/** Px per second a wave runs, and how fast it dies out: heavy liquid is quick and soon still */
const PACE = 230
const LOSS = 9

/** Waves on the skin of metal: a height field on a coarse grid that reflects them at its edges */
export class Waves {
  nx = 2
  ny = 2
  cell = 4
  /** Slopes in x and y per cell, for the shader */
  readonly slopes = new Float32Array(COLUMNS * ROWS * 2)
  /** Counts the changes of `slopes` */
  turn = 0
  /** Whether anything still moves */
  awake = false
  private h = new Float32Array(COLUMNS * ROWS)
  private v = new Float32Array(COLUMNS * ROWS)
  private w = 0
  private tall = 0

  resize(w: number, h: number) {
    if (Math.abs(w - this.w) < 0.5 && Math.abs(h - this.tall) < 0.5) return
    this.w = w
    this.tall = h
    this.cell = Math.max(3, w / COLUMNS, h / ROWS)
    this.nx = clamp(Math.round(w / this.cell), 2, COLUMNS)
    this.ny = clamp(Math.round(h / this.cell), 2, ROWS)
    this.clear()
  }

  clear() {
    this.h.fill(0)
    this.v.fill(0)
    this.slopes.fill(0)
    this.turn++
    this.awake = false
  }

  /** Pushes the surface at a place in px from the left top: `by` px per second, over `size` px */
  push(x: number, y: number, size: number, by: number) {
    const { nx, ny, cell, v } = this
    const reach = Math.max(size, cell) / cell
    const cx = x / cell - 0.5
    const cy = y / cell - 0.5
    for (let j = Math.max(0, Math.floor(cy - reach * 2.5)); j < Math.min(ny, cy + reach * 2.5); j++) {
      for (let i = Math.max(0, Math.floor(cx - reach * 2.5)); i < Math.min(nx, cx + reach * 2.5); i++) {
        v[j * nx + i]! += by * Math.exp(-((i - cx) ** 2 + (j - cy) ** 2) / (reach * reach))
      }
    }
    this.awake = true
  }

  step(dt: number) {
    if (!this.awake) return
    const { nx, ny, cell, h, v, slopes } = this
    const parts = Math.max(1, Math.ceil(dt * PACE / cell / 0.6))
    const s = dt / parts
    const pull = (PACE / cell) ** 2 * s
    const keep = Math.exp(-LOSS * s)
    let most = 0
    for (let n = 0; n < parts; n++) {
      for (let j = 0; j < ny; j++) {
        const up = j ? -nx : 0
        const down = j < ny - 1 ? nx : 0
        for (let i = 0; i < nx; i++) {
          const at = j * nx + i
          const here = h[at]!
          v[at] = (v[at]! + (h[at + up]! + h[at + down]! + h[i ? at - 1 : at]! + h[i < nx - 1 ? at + 1 : at]! - 4 * here) * pull) * keep
        }
      }
      let mean = 0
      for (let at = 0; at < nx * ny; at++) mean += h[at]! += v[at]! * s
      // What goes down in one place comes up in another
      mean /= nx * ny
      for (let at = 0; at < nx * ny; at++) h[at]! -= mean
    }
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const at = j * nx + i
        const sx = (h[j * nx + Math.min(nx - 1, i + 1)]! - h[j * nx + Math.max(0, i - 1)]!) / (2 * cell)
        const sy = (h[Math.min(ny - 1, j + 1) * nx + i]! - h[Math.max(0, j - 1) * nx + i]!) / (2 * cell)
        slopes[at * 2] = sx
        slopes[at * 2 + 1] = sy
        most = Math.max(most, Math.abs(sx), Math.abs(sy))
      }
    }
    this.turn++
    if (most < 0.005) this.clear()
  }
}
