import { clamp, distance, edgeAt, perimeter, smooth, type Ice } from './stage'

const STEPS = 14
/** Upper bound on cells, so big elements get coarser ones rather than slower frames */
const MAX_CELLS = 6400

const HASH = Float32Array.from({ length: 1024 }, (_, i) => {
  const v = Math.sin(i * 57.31 + 2.3) * 31415.927
  return v - Math.floor(v)
})
function wobble(x: number, y: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const fx = x - xi
  const fy = y - yi
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const at = (i: number, j: number) => HASH[(xi + i + (yi + j) * 61) & 1023]!
  const top = at(0, 0) + (at(1, 0) - at(0, 0)) * u
  return top + (at(0, 1) + (at(1, 1) - at(0, 1)) * u - top) * v - 0.5
}

/**
 * Cold air as a small fluid: mist forms at the ice, is heavier than the air and pours off the element,
 * which is solid. Warm, it rises as steam instead.
 */
export class ColdAir {
  mist: Float32Array
  private mistNext: Float32Array
  private u: Float32Array
  private v: Float32Array
  private un: Float32Array
  private vn: Float32Array
  private p: Float32Array
  private div: Float32Array
  private solid: Uint8Array
  /** 1 at the outline, fading out from it */
  private near: Float32Array
  private blast = 0
  /** Cells around the outline where mist forms, and which way that is */
  private sources: { i: number, ny: number, s: number }[] = []
  readonly pixels: Uint8Array
  alive = false

  constructor(readonly cols: number, readonly rows: number, readonly cell: number, private ice: Ice) {
    const n = cols * rows
    const field = () => new Float32Array(n)
    this.mist = field()
    this.mistNext = field()
    this.u = field()
    this.v = field()
    this.un = field()
    this.vn = field()
    this.p = field()
    this.div = field()
    this.solid = new Uint8Array(n)
    this.near = field()
    this.pixels = new Uint8Array(n)
    for (let y = 0, i = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++, i++) {
        const d = distance(ice, (x + 0.5) * cell - ice.x, (y + 0.5) * cell - ice.y)
        if (d < -cell * 0.35) this.solid[i] = 1
        else this.near[i] = Math.exp(-Math.max(0, d) / 14)
      }
    }
    const around = perimeter(ice)
    for (let s = 0; s < around; s += cell * 0.9) {
      const e = edgeAt(ice, s)
      const x = Math.floor((ice.x + e.x + e.nx * cell) / cell)
      const y = Math.floor((ice.y + e.y + e.ny * cell) / cell)
      for (const more of [0, 1, 2]) {
        const at = (y + Math.round(e.ny * more)) * cols + x + Math.round(e.nx * more)
        if (x > 2 && y > 2 && x < cols - 3 && y < rows - 3) this.sources.push({ i: at, ny: e.ny, s })
      }
    }
  }

  static fit(w: number, h: number, ice: Ice) {
    const cell = Math.max(4 * (0.55 + 0.45 * ice.k), Math.sqrt(w * h / MAX_CELLS))
    return new ColdAir(Math.ceil(w / cell), Math.ceil(h / cell), cell, ice)
  }

  /** A blow from the point of impact that drives the mist outwards */
  blow(x: number, y: number, power: number) {
    const { cols, rows, cell, ice } = this
    for (let j = 1; j < rows - 1; j++) {
      for (let i = 1; i < cols - 1; i++) {
        const at = j * cols + i
        if (this.solid[at]) continue
        const dx = (i + 0.5) * cell - ice.x - x
        const dy = (j + 0.5) * cell - ice.y - y
        const d = Math.hypot(dx, dy) + 1
        const near = this.near[at]!
        this.u[at] = this.u[at]! + dx / d * power * near
        this.v[at] = this.v[at]! + dy / d * power * near
        this.mist[at] = Math.min(1.3, this.mist[at]! + near * (0.6 + wobble(i * 0.3, j * 0.3) * 1.2) * (0.35 + 0.65 * ice.k))
      }
    }
    this.blast = power / this.cell
  }

  private advect(src: Float32Array, dst: Float32Array, dt: number, damp: number) {
    const { cols, rows, u, v, solid } = this
    const k = dt / this.cell
    for (let y = 0, i = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++, i++) {
        if (solid[i]) {
          dst[i] = 0
          continue
        }
        const sx = clamp(x - u[i]! * k, 0, cols - 1.001)
        const sy = clamp(y - v[i]! * k, 0, rows - 1.001)
        const xi = sx | 0
        const yi = sy | 0
        const fx = sx - xi
        const fy = sy - yi
        const j = yi * cols + xi
        const a = src[j]! + (src[j + 1]! - src[j]!) * fx
        const b = src[j + cols]! + (src[j + cols + 1]! - src[j + cols]!) * fx
        dst[i] = (a + (b - a) * fy) * damp
      }
    }
  }

  step(dt: number, time: number, flow: number, warm: number) {
    const { cols, rows, solid, sources } = this
    let { u, v } = this
    const { mist, p, div } = this
    if (flow > 0) {
      for (const o of sources) {
        const patch = smooth(-0.3, 0.32, wobble(o.s * 0.03, time * 0.5))
        // Cold air gathers on top and pours over; steam leaves the top edge
        const share = warm ? 0.35 + 0.65 * clamp(-o.ny) : 0.62 + 0.38 * Math.abs(o.ny)
        const to = flow * patch * share
        if (mist[o.i]! < to) mist[o.i] = mist[o.i]! + (to - mist[o.i]!) * Math.min(1, dt * 14)
      }
    }
    const pull = 430 - 760 * warm
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1, i = y * cols + 1; x < cols - 1; x++, i++) {
        const m = mist[i]!
        if (solid[i] || m < 0.004) continue
        v[i] = v[i]! + (pull * m + wobble(x * 0.17 + 9, y * 0.17 - time * 0.7) * 170 * m) * dt
        u[i] = u[i]! + wobble(x * 0.15, y * 0.15 + time * 0.8) * 420 * m * dt
      }
    }
    const damp = Math.exp(-0.8 * dt)
    this.advect(u, this.un, dt, damp)
    this.advect(v, this.vn, dt, damp)
    ;[this.u, this.un] = [this.un, u]
    ;[this.v, this.vn] = [this.vn, v]
    u = this.u
    v = this.v
    // Air can't be squeezed: push it aside, round the element. A burst makes room at the outline for a moment
    this.blast *= Math.exp(-9 * dt)
    const { near, blast } = this
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1, i = y * cols + 1; x < cols - 1; x++, i++) {
        div[i] = solid[i] ? 0 : (u[i + 1]! - u[i - 1]! + v[i + cols]! - v[i - cols]!) * 0.5 - blast * near[i]!
        p[i] = p[i]! * 0.8
      }
    }
    for (let n = 0; n < STEPS; n++) {
      for (let y = 1; y < rows - 1; y++) {
        for (let x = 1, i = y * cols + 1; x < cols - 1; x++, i++) {
          if (solid[i]) continue
          const c = p[i]!
          const sum = (solid[i - 1] ? c : p[i - 1]!) + (solid[i + 1] ? c : p[i + 1]!) + (solid[i - cols] ? c : p[i - cols]!) + (solid[i + cols] ? c : p[i + cols]!)
          p[i] = c + ((sum - div[i]!) * 0.25 - c) * 1.5
        }
      }
    }
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1, i = y * cols + 1; x < cols - 1; x++, i++) {
        if (solid[i]) continue
        const c = p[i]!
        u[i] = u[i]! - ((solid[i + 1] ? c : p[i + 1]!) - (solid[i - 1] ? c : p[i - 1]!)) * 0.5
        v[i] = v[i]! - ((solid[i + cols] ? c : p[i + cols]!) - (solid[i - cols] ? c : p[i - cols]!)) * 0.5
      }
    }
    this.advect(mist, this.mistNext, dt, Math.exp(-(0.38 + 0.6 * warm + (flow ? 0 : 0.7)) * dt))
    ;[this.mist, this.mistNext] = [this.mistNext, mist]
    let most = 0
    for (let i = 0; i < this.mist.length; i++) {
      const m = this.mist[i]!
      if (m > most) most = m
      this.pixels[i] = Math.min(255, m * 212)
    }
    this.alive = most > 0.04
  }

  /** Lets the mist reach under the edge of the element, so no gap shows there */
  bleed() {
    const { cols, rows, solid, pixels } = this
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1, i = y * cols + 1; x < cols - 1; x++, i++) {
        if (solid[i]) pixels[i] = Math.max(solid[i - 1] ? 0 : pixels[i - 1]!, solid[i + 1] ? 0 : pixels[i + 1]!, solid[i - cols] ? 0 : pixels[i - cols]!, solid[i + cols] ? 0 : pixels[i + cols]!)
      }
    }
  }
}
