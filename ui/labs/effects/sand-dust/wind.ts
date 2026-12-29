import { noise, noiseRow } from './stage'

const PASSES = 14
const LIGHT_PASSES = 6

/** A small 2D wind simulation on a coarse grid: gusts are forced in, eddies form round what stands in the way */
export class Wind {
  u: Float32Array
  v: Float32Array
  /** How closed each cell is, 0–1 */
  readonly block: Float32Array
  /** Air pushed into each cell, for puffs */
  readonly source: Float32Array
  /**
   * `v` with a pull towards passing streaks: sand on the wind runs together in snakes, which air alone never
   * does. This is what carries the sand
   */
  readonly fall: Float32Array
  private readonly streak: Float32Array
  private un: Float32Array
  private vn: Float32Array
  readonly p: Float32Array
  private readonly div: Float32Array
  private readonly curl: Float32Array
  /** One row each of the noise the gusts are made of */
  private readonly rows: Float32Array[]
  /** Result of the last `sample` */
  x = 0
  y = 0

  constructor(readonly w: number, readonly h: number, readonly cell: number) {
    const n = w * h
    this.u = new Float32Array(n)
    this.v = new Float32Array(n)
    this.un = new Float32Array(n)
    this.vn = new Float32Array(n)
    this.p = new Float32Array(n)
    this.div = new Float32Array(n)
    this.curl = new Float32Array(n)
    this.block = new Float32Array(n)
    this.source = new Float32Array(n)
    this.streak = new Float32Array(n)
    this.fall = new Float32Array(n)
    this.rows = Array.from({ length: 4 }, () => new Float32Array(w))
  }

  /** Goes on with the air of another grid, where the two overlap */
  inherit(from: Wind) {
    const w = Math.min(this.w, from.w)
    for (let y = Math.min(this.h, from.h) - 1; y >= 0; y--) {
      for (const key of ['u', 'v', 'p', 'fall'] as const) this[key].set(from[key].subarray(y * from.w, y * from.w + w), y * this.w)
    }
  }

  /** Wind speed in px/s at a canvas position, written to `x` and `y` */
  sample(px: number, py: number) {
    const { w, h, u, fall } = this
    let gx = px / this.cell - 0.5
    let gy = py / this.cell - 0.5
    gx = gx < 0 ? 0 : gx > w - 1.001 ? w - 1.001 : gx
    gy = gy < 0 ? 0 : gy > h - 1.001 ? h - 1.001 : gy
    const xi = gx | 0
    const yi = gy | 0
    const fx = gx - xi
    const fy = gy - yi
    const j = yi * w + xi
    const a = (1 - fx) * (1 - fy)
    const b = fx * (1 - fy)
    const c = (1 - fx) * fy
    const d = fx * fy
    this.x = u[j]! * a + u[j + 1]! * b + u[j + w]! * c + u[j + w + 1]! * d
    this.y = fall[j]! * a + fall[j + 1]! * b + fall[j + w]! * c + fall[j + w + 1]! * d
  }

  /** A puff: air that pushes out in all directions from a point */
  puff(px: number, py: number, radius: number, strength: number) {
    const { w, h, cell } = this
    const reach = radius * 2.5
    const right = Math.min(w - 1, (px + reach) / cell)
    const bottom = Math.min(h - 1, (py + reach) / cell)
    for (let y = Math.max(1, (py - reach) / cell | 0); y < bottom; y++) {
      for (let x = Math.max(1, (px - reach) / cell | 0); x < right; x++) {
        const d = Math.hypot((x + 0.5) * cell - px, (y + 0.5) * cell - py) / radius
        if (d < 2.5) this.source[y * w + x] = this.source[y * w + x]! + strength * Math.exp(-d * d)
      }
    }
  }

  private advect(src: Float32Array, dst: Float32Array, dt: number) {
    const { w, h, u, v } = this
    const k = dt / this.cell
    const keep = Math.exp(-dt * 0.7)
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        let sx = x - u[i]! * k
        let sy = y - v[i]! * k
        sx = sx < 0 ? 0 : sx > w - 1.001 ? w - 1.001 : sx
        sy = sy < 0 ? 0 : sy > h - 1.001 ? h - 1.001 : sy
        const xi = sx | 0
        const yi = sy | 0
        const fx = sx - xi
        const fy = sy - yi
        const j = yi * w + xi
        const a = src[j]! + (src[j + 1]! - src[j]!) * fx
        const b = src[j + w]! + (src[j + w + 1]! - src[j + w]!) * fx
        dst[i] = (a + (b - a) * fy) * keep
      }
    }
  }

  /** `blow` is the mean wind to the right in px/s, `lift` the share of it that goes up */
  step(dt: number, time: number, blow: number, lift: number, light = false) {
    const { w, h, cell, block, curl, div, p, source, streak, fall } = this
    const [fronts, eddies, swells, lifts] = this.rows as [Float32Array, Float32Array, Float32Array, Float32Array]
    let { u, v } = this
    const pull = 1 - Math.exp(-dt * (blow ? 3.4 : 0.8))
    const rough = Math.abs(blow)
    const run = time * blow / cell
    for (let y = 0, i = 0; y < h; y++) {
      // Gust fronts travel along with the wind; the eddies in them are smaller and faster
      noiseRow(fronts, w, -run * 0.05, 0.05, y * 0.05 + time * 0.5)
      noiseRow(eddies, w, 31 - run * 0.8 * 0.17, 0.17, y * 0.17 + time * 1.3)
      noiseRow(swells, w, 77 - run * 0.7 * 0.06, 0.06, y * 0.07 - time * 0.9)
      noiseRow(lifts, w, 13 - run * 0.75 * 0.16, 0.16, y * 0.18 + time)
      for (let x = 0; x < w; x++, i++) {
        const front = fronts[x]!
        const goalU = blow * (1 + 0.6 * front + 0.4 * eddies[x]!)
        const goalV = rough * (0.55 * swells[x]! + 0.6 * lifts[x]! - lift)
        const sx = (x - run * 0.9) * 0.045
        const sy = y * 0.3 + front * 2.5 + x * 0.05
        streak[i] = (noise(sx, sy + 0.35) - noise(sx, sy - 0.35)) * rough * 0.62
        const open = 0.18 + 0.82 * (1 - block[i]!)
        u[i] = (u[i]! + (goalU - u[i]!) * pull) * open
        v[i] = (v[i]! + (goalV - v[i]!) * pull) * open
      }
    }

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) curl[i] = (v[i + 1]! - v[i - 1]! - u[i + w]! + u[i - w]!) * 0.5
    }
    // Vorticity confinement keeps the small eddies the coarse grid would smooth away
    for (let y = 2; y < h - 2; y++) {
      for (let x = 2, i = y * w + 2; x < w - 2; x++, i++) {
        const gx = Math.abs(curl[i + 1]!) - Math.abs(curl[i - 1]!)
        const gy = Math.abs(curl[i + w]!) - Math.abs(curl[i - w]!)
        const f = 10 * dt * curl[i]! / (Math.sqrt(gx * gx + gy * gy) + 0.01)
        u[i] = u[i]! + gy * f
        v[i] = v[i]! - gx * f
      }
    }

    this.advect(u, this.un, dt)
    this.advect(v, this.vn, dt)
    this.u = this.un
    this.v = this.vn
    this.un = u
    this.vn = v
    u = this.u
    v = this.v

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
        div[i] = (u[i + 1]! - u[i - 1]! + v[i + w]! - v[i - w]!) * 0.5 - source[i]!
        p[i] = p[i]! * 0.8
      }
    }
    source.fill(0)
    // Every other cell in turn, like a chessboard, so no cell has to wait for the one before it
    for (let k = 0; k < (light ? LIGHT_PASSES : PASSES) * 2; k++) {
      for (let y = 1; y < h - 1; y++) {
        for (let i = y * w + 1 + ((y + k) & 1), end = y * w + w - 1; i < end; i += 2) {
          p[i] = (p[i - 1]! + p[i + 1]! + p[i - w]! + p[i + w]! - div[i]!) * 0.375 - p[i]! * 0.5
        }
      }
    }
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
        u[i] = u[i]! - (p[i + 1]! - p[i - 1]!) * 0.5
        v[i] = v[i]! - (p[i + w]! - p[i - w]!) * 0.5
      }
    }
    for (let i = 0; i < fall.length; i++) fall[i] = v[i]! + streak[i]!
  }
}
