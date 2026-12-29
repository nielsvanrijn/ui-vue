export interface Rgb { r: number, g: number, b: number }

/** Where a solid element lies in the gas, in px */
export interface Box {
  w: number
  h: number
  radius: number
  ox: number
  oy: number
}

/** One picture of the gas, a pixel per cell */
interface Shot {
  flames: HTMLCanvasElement
  haze: HTMLCanvasElement
}

export const LUT = 256
/** Heat cells along a tile; the velocity has half as many */
const TILE = 8
const HALF = TILE / 2
/** Steps a tile stays awake after the gas has left it */
const LINGER = 6
/** Upward speed in px/s of a fully burning column */
const DRAFT = 150

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

const HASH = new Float32Array(1024)
for (let i = 0; i < 1024; i++) {
  const v = Math.sin(i * 127.1 + 11.7) * 43758.5453
  HASH[i] = v - Math.floor(v)
}

/** Smooth 2D value noise, 0–1 */
export function noise(x: number, y: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const fx = x - xi
  const fy = y - yi
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const a = HASH[(xi + yi * 57) & 1023]!
  const b = HASH[(xi + 1 + yi * 57) & 1023]!
  const c = HASH[(xi + (yi + 1) * 57) & 1023]!
  const d = HASH[(xi + 1 + (yi + 1) * 57) & 1023]!
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

/** A rectangle that grows with what is added to it */
class Area {
  x0 = Infinity
  y0 = Infinity
  x1 = 0
  y1 = 0

  add(x0: number, y0: number, x1: number, y1: number) {
    if (x0 < this.x0) this.x0 = x0
    if (y0 < this.y0) this.y0 = y0
    if (x1 > this.x1) this.x1 = x1
    if (y1 > this.y1) this.y1 = y1
  }

  reset() {
    this.x0 = this.y0 = Infinity
    this.x1 = this.y1 = 0
  }
}

const sheet = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

/**
 * A small 2D gas simulation (semi-Lagrangian advection, buoyancy, vorticity confinement, pressure projection).
 * Heat and smoke live on a grid twice as fine as the velocity. Elements are solid, so the flow wraps round them.
 * The grid is divided into tiles, and only those with gas in or near them are worked on.
 */
export class Gas {
  private heat: Float32Array
  private heatNext: Float32Array
  private smoke: Float32Array
  private smokeNext: Float32Array
  private u: Float32Array
  private v: Float32Array
  private un: Float32Array
  private vn: Float32Array
  private p: Float32Array
  private div: Float32Array
  private curl: Float32Array
  private push: Float32Array
  /** Updraft per column, 0–1.5: burning columns pull air up with them */
  private draft: Float32Array
  private draftNext: Float32Array
  private solid: Uint8Array
  /** 0 inside an element, 1 in the open, soft at the edge */
  private open: Float32Array
  private boxes: Box[] = []
  /** Solid cells beside open ones */
  private walls: number[] = []

  private readonly tw: number
  private readonly th: number
  private hotTiles: Uint8Array
  private smokyTiles: Uint8Array
  private near: Uint8Array
  /** Steps until both buffers of a tile are empty again */
  private heatLeft: Uint8Array
  private smokeLeft: Uint8Array
  /** Tiles with a flow, counting down once the gas has gone */
  private awake: Uint8Array
  private remap = true
  /** Start and end of each run of open cells */
  private runs: number[] = []
  /** The same without the rim, with a flag for cells that touch a solid */
  private core: number[] = []

  /** Lattice cell and weight of the fraying noise per column */
  private frayX: Int32Array
  private frayU: Float32Array
  private rowU: Float32Array
  private rowV: Float32Array
  /** Fastest flow in px/s, which decides how far heat can get in one step */
  private fastest = 0

  hot = 0
  smoky = 0
  /** Passes of the pressure solver per step */
  passes = 14
  private shots: [Shot, Shot]
  private blend?: HTMLCanvasElement
  private flamesImg: ImageData
  private hazeImg: ImageData
  private flamesPx: Uint32Array
  private hazePx: Uint32Array
  private inked = new Area()
  private inkedBefore = new Area()
  private hazed = new Area()
  private hazedBefore = new Area()

  constructor(readonly w: number, readonly h: number, readonly cell: number) {
    const n = w * h
    const m = n * 4
    this.heat = new Float32Array(m)
    this.heatNext = new Float32Array(m)
    this.open = new Float32Array(m).fill(1)
    this.smoke = new Float32Array(n)
    this.smokeNext = new Float32Array(n)
    this.u = new Float32Array(n)
    this.v = new Float32Array(n)
    this.un = new Float32Array(n)
    this.vn = new Float32Array(n)
    this.p = new Float32Array(n)
    this.div = new Float32Array(n)
    this.curl = new Float32Array(n)
    this.push = new Float32Array(n)
    this.draft = new Float32Array(w)
    this.draftNext = new Float32Array(w)
    this.solid = new Uint8Array(n)

    this.tw = Math.ceil(w / HALF)
    this.th = Math.ceil(h / HALF)
    const tiles = this.tw * this.th
    this.hotTiles = new Uint8Array(tiles)
    this.smokyTiles = new Uint8Array(tiles)
    this.near = new Uint8Array(tiles)
    this.heatLeft = new Uint8Array(tiles)
    this.smokeLeft = new Uint8Array(tiles)
    this.awake = new Uint8Array(tiles)

    this.frayX = new Int32Array(w * 2)
    this.frayU = new Float32Array(w * 2)
    for (let x = 0; x < w * 2; x++) {
      const at = x * 0.17
      const f = at - Math.floor(at)
      this.frayX[x] = Math.floor(at)
      this.frayU[x] = f * f * (3 - 2 * f)
    }
    this.rowU = new Float32Array(w)
    this.rowV = new Float32Array(w)

    const shot = () => ({ flames: sheet(w * 2, h * 2), haze: sheet(w, h) })
    this.shots = [shot(), shot()]
    this.flamesImg = new ImageData(w * 2, h * 2)
    this.hazeImg = new ImageData(w, h)
    this.flamesPx = new Uint32Array(this.flamesImg.data.buffer)
    this.hazePx = new Uint32Array(this.hazeImg.data.buffer)
  }

  /** Marks the elements as solid */
  block(boxes: Box[]) {
    if (!boxes.length) return
    const same = (a: Box, b: Box) => Math.abs(a.ox - b.ox) < 0.05 && Math.abs(a.oy - b.oy) < 0.05 && a.w === b.w && a.h === b.h && a.radius === b.radius
    const gone = this.boxes.filter(b => !boxes.some(o => same(o, b)))
    const fresh = boxes.filter(b => !this.boxes.some(o => same(o, b)))
    if (!gone.length && !fresh.length) return
    const changed = [...gone, ...fresh]
    for (const b of gone) this.clearBox(b)
    const pad = this.cell * 2
    const touches = (a: Box, b: Box) => a.ox < b.ox + b.w + pad && b.ox < a.ox + a.w + pad && a.oy < b.oy + b.h + pad && b.oy < a.oy + a.h + pad
    for (const b of boxes) if (changed.some(c => touches(b, c))) this.stamp(b)
    this.boxes = boxes.map(b => ({ ...b }))
    this.findWalls()
    this.remap = true
  }

  /** Cells of a box and a little round it: from and to, across and down */
  private span(b: Box, cell: number, w: number, h: number) {
    return [
      Math.max(0, Math.floor(b.ox / cell) - 1), Math.min(w, Math.ceil((b.ox + b.w) / cell) + 1),
      Math.max(0, Math.floor(b.oy / cell) - 1), Math.min(h, Math.ceil((b.oy + b.h) / cell) + 1),
    ] as const
  }

  private clearBox(b: Box) {
    const { w, h, cell } = this
    const [ax, bx, ay, by] = this.span(b, cell, w, h)
    for (let y = ay; y < by; y++) this.solid.fill(0, y * w + ax, Math.max(y * w + ax, y * w + bx))
    const [cx, dx, cy, dy] = this.span(b, cell / 2, w * 2, h * 2)
    for (let y = cy; y < dy; y++) this.open.fill(1, y * w * 2 + cx, Math.max(y * w * 2 + cx, y * w * 2 + dx))
  }

  private stamp(b: Box) {
    const { w, h, cell, solid, open, u, v, un, vn } = this
    const W = w * 2
    const half = cell / 2
    const midX = b.ox + b.w / 2
    const midY = b.oy + b.h / 2
    const inX = b.w / 2 - b.radius
    const inY = b.h / 2 - b.radius
    /** Signed distance to the outline */
    const sd = (x: number, y: number) => {
      const qx = Math.abs(x - midX) - inX
      const qy = Math.abs(y - midY) - inY
      if (qx <= 0 || qy <= 0) return Math.max(qx, qy) - b.radius
      return Math.sqrt(qx * qx + qy * qy) - b.radius
    }
    const [ax, bx, ay, by] = this.span(b, cell, w, h)
    for (let y = ay; y < by; y++) {
      for (let x = ax, i = y * w + ax; x < bx; x++, i++) {
        if (solid[i] || sd((x + 0.5) * cell, (y + 0.5) * cell) >= -cell * 0.4) continue
        solid[i] = 1
        u[i] = v[i] = un[i] = vn[i] = 0
      }
    }
    const [cx, dx, cy, dy] = this.span(b, half, W, h * 2)
    for (let y = cy; y < dy; y++) {
      for (let x = cx, i = y * W + cx; x < dx; x++, i++) {
        if (!open[i]) continue
        const d = sd((x + 0.5) * half, (y + 0.5) * half)
        if (d < 0.4) open[i] = Math.min(open[i]!, smooth(-1.2, 0.4, d))
      }
    }
  }

  private findWalls() {
    const { w, h, solid, walls } = this
    walls.length = 0
    for (const b of this.boxes) {
      const [ax, bx, ay, by] = this.span(b, this.cell, w, h)
      for (let y = Math.max(1, ay); y < Math.min(h - 1, by); y++) {
        for (let x = Math.max(1, ax), i = y * w + x; x < Math.min(w - 1, bx); x++, i++) {
          if (solid[i] && !(solid[i - 1] && solid[i + 1] && solid[i - w] && solid[i + w])) walls.push(i)
        }
      }
    }
  }

  /** Adds heat and momentum at a position in px */
  feed(x: number, y: number, heat: number, vx: number, vy: number, dt: number) {
    const { w, h, cell } = this
    const W = w * 2
    const c = cell / 2
    const fx = Math.floor(x / c)
    const fy = Math.floor(y / c)
    const share = Math.min(1, dt * 40)
    for (let j = -1; j <= 1; j++) {
      const to = heat * (j ? 0.85 : 1)
      for (let i = -1; i <= 1; i++) {
        const gx = fx + i
        const gy = fy + j
        if (gx < 1 || gy < 1 || gx >= W - 1 || gy >= h * 2 - 1) continue
        const k = gy * W + gx
        if (this.heat[k]! >= to) continue
        this.heat[k] = this.heat[k]! + (to - this.heat[k]!) * share
        this.hotTiles[(gy >> 3) * this.tw + (gx >> 3)] = 1
      }
    }
    const cx = Math.floor(x / cell)
    const cy = Math.floor(y / cell)
    if (cx < 1 || cy < 1 || cx >= w - 1 || cy >= h - 1) return
    const k = cy * w + cx
    const a = Math.min(1, dt * 14)
    this.u[k] = this.u[k]! + (vx - this.u[k]!) * a
    this.v[k] = this.v[k]! + (vy - this.v[k]!) * a
    this.push[k] = heat * 26
    this.draftNext[cx] = Math.max(this.draftNext[cx]!, heat)
  }

  puff(x: number, y: number, amount: number, radius: number) {
    const { w, h, cell } = this
    const r = Math.ceil(radius / cell)
    const cx = Math.round(x / cell)
    const cy = Math.round(y / cell)
    for (let j = -r; j <= r; j++) {
      for (let i = -r; i <= r; i++) {
        const gx = cx + i
        const gy = cy + j
        if (gx < 1 || gy < 1 || gx >= w - 1 || gy >= h - 1) continue
        const d = Math.hypot(i, j) / (r + 0.01)
        const k = gy * w + gx
        if (d >= 1 || this.solid[k]) continue
        this.smoke[k] = Math.min(1.4, this.smoke[k]! + amount * (1 - d * d))
        this.smokyTiles[(gy >> 2) * this.tw + (gx >> 2)] = 1
      }
    }
    if (cx > 0 && cy > 0 && cx < w && cy < h) this.v[cy * w + cx] = this.v[cy * w + cx]! - 60 * amount
  }

  /** Takes over what burns on another grid in the same place */
  adopt(from: Gas) {
    const { w, h, tw } = this
    const k = this.cell / from.cell
    const near = (x: number, max: number) => Math.min(max - 1, ((x + 0.5) * k) | 0)
    for (let y = 0; y < h * 2; y++) {
      const row = near(y, from.h * 2) * from.w * 2
      for (let x = 0; x < w * 2; x++) {
        const heat = this.heat[y * w * 2 + x] = from.heat[row + near(x, from.w * 2)]!
        if (heat > 0) this.hotTiles[(y >> 3) * tw + (x >> 3)] = 1
      }
    }
    for (let y = 0; y < h; y++) {
      const row = near(y, from.h) * from.w
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        const j = row + near(x, from.w)
        this.u[i] = from.u[j]!
        this.v[i] = from.v[j]!
        this.smoke[i] = from.smoke[j]!
        if (this.smoke[i]! > 0.01) this.smokyTiles[(y >> 2) * tw + (x >> 2)] = 1
      }
    }
    for (let x = 0; x < w; x++) this.draft[x] = from.draft[near(x, from.w)]!
    this.hot = from.hot
    this.smoky = from.smoky
  }

  /** Takes most of the heat out */
  quench() {
    for (let i = 0; i < this.heat.length; i++) this.heat[i] = this.heat[i]! * 0.35
  }

  private at(x: number, y: number) {
    const cx = Math.max(0, Math.min(this.w - 1, Math.floor(x / this.cell)))
    const cy = Math.max(0, Math.min(this.h - 1, Math.floor(y / this.cell)))
    return cy * this.w + cx
  }

  /** Sideways velocity in px/s at a position */
  flowX(x: number, y: number) {
    return this.u[this.at(x, y)]!
  }

  flowY(x: number, y: number) {
    const i = this.at(x, y)
    // Air that isn't worked out still rises above the fire
    if (!this.awake[(Math.floor(i / this.w) >> 2) * this.tw + ((i % this.w) >> 2)]) return -DRAFT * this.draft[i % this.w]!
    return this.v[i]!
  }

  /** Marks in `to` every tile within `reach` of one marked in `from` */
  private spread(from: Uint8Array, to: Uint8Array, reach: number, mark: number) {
    const { tw, th } = this
    for (let y = 0, i = 0; y < th; y++) {
      for (let x = 0; x < tw; x++, i++) {
        if (!from[i]) continue
        const x0 = Math.max(0, x - reach)
        const x1 = Math.min(tw - 1, x + reach)
        for (let j = Math.max(0, y - reach); j <= Math.min(th - 1, y + reach); j++) to.fill(mark, j * tw + x0, j * tw + x1 + 1)
      }
    }
  }

  /** Wakes the tiles round the gas and lets go of those it has left */
  private wake(reach: number) {
    const { awake, near, tw, w, h, u, v, un, vn, p, curl, draft, solid } = this
    near.fill(reach < Infinity ? 0 : 1)
    if (reach < Infinity) this.spread(this.hotTiles, near, reach, 1)
    this.spread(this.smokyTiles, near, 1, 1)
    for (let t = 0; t < near.length; t++) {
      const was = awake[t]!
      if (near[t]) awake[t] = LINGER
      else if (was) awake[t] = was - 1
      if (!was === !awake[t]) continue
      this.remap = true
      const x0 = (t % tw) * HALF
      const x1 = Math.min(w, x0 + HALF)
      const y0 = Math.floor(t / tw) * HALF
      for (let y = y0; y < Math.min(h, y0 + HALF); y++) {
        for (let x = x0, i = y * w + x0; x < x1; x++, i++) {
          if (was) u[i] = v[i] = un[i] = vn[i] = p[i] = curl[i] = 0
          else if (!solid[i]) v[i] = Math.min(v[i]!, -DRAFT * draft[x]!)
        }
      }
    }
    if (this.remap) this.map()
  }

  /** Lists the runs of cells to work on, so the loops skip solids and still air */
  private map() {
    const { w, h, tw, th, awake, solid, runs, core, p } = this
    this.remap = false
    runs.length = core.length = 0
    for (let y = 0; y < h; y++) {
      const row = (y >> 2) * tw
      const top = (y & 3) === 0
      const end = (y & 3) === 3
      let start = -1
      let from = -1
      let kind = 0
      for (let t = 0; t < tw; t++) {
        const on = awake[row + t]
        const x0 = t * HALF
        const shutY = !on || y === 0 || y === h - 1 || (top && !awake[row + t - tw]) || (end && (y >> 2) + 1 < th && !awake[row + t + tw])
        for (let x = x0, i = y * w + x0; x < Math.min(w, x0 + HALF); x++, i++) {
          const open = on && !solid[i]
          if (open && start < 0) start = i
          else if (!open && start >= 0) {
            runs.push(start, i)
            start = -1
          }
          // The outermost cells only carry the flow along, as at the edge of the grid
          const rim = shutY || x === 0 || x === w - 1 || (x === x0 && !awake[row + t - 1]) || (x === x0 + 3 && !awake[row + t + 1])
          const now = !open || rim ? 0 : solid[i - 1] || solid[i + 1] || solid[i - w] || solid[i + w] ? 2 : 1
          if (open && rim) p[i] = 0
          if (now === kind) continue
          if (kind) core.push(from, i, kind - 1)
          kind = now
          from = i
        }
      }
      if (start >= 0) runs.push(start, (y + 1) * w)
      if (kind) core.push(from, (y + 1) * w, kind - 1)
    }
  }

  /**
   * Advances the gas and paints it, in packed colours by temperature and by density.
   * The air is worked out up to `reach` tiles away from the heat: small flames need little, a jet moves all of it.
   */
  step(dt: number, time: number, flame: Uint32Array, grey: Uint32Array, reach: number) {
    this.move(dt, time, reach)
    this.burn(dt, time, flame)
    this.drift(dt, grey)
    this.shoot()
  }

  /** The flow: forces, advection and pressure */
  private move(dt: number, time: number, reach: number) {
    const { w, cell, solid, draft, draftNext, runs, core, curl, div, p, push, heat, smoke } = this
    let { u, v } = this
    const W = w * 2

    // The updraft builds and fades slowly and spreads to neighbouring columns
    for (let x = 1; x < w - 1; x++) {
      const near = Math.max(draftNext[x]!, draft[x - 1]! * 0.95, draft[x + 1]! * 0.95)
      draft[x] = draft[x]! + (near - draft[x]!) * Math.min(1, dt * (near > draft[x]! ? 40 : 2.2))
    }
    draftNext.fill(0)
    this.wake(reach)

    // Updraft and buoyancy, plus a slow sideways breeze that bends the flames
    const pull = Math.min(1, dt * 14)
    for (let r = 0; r < core.length; r += 3) {
      const from = core[r]!
      const y = Math.floor(from / w)
      for (let i = from, x = from - y * w, k = y * 2 * W + x * 2; i < core[r + 1]!; i++, x++, k += 2) {
        const to = -DRAFT * draft[x]!
        if (to < -4 && v[i]! > to) v[i] = v[i]! + (to - v[i]!) * pull
        const t = heat[k]! + heat[k + W + 1]!
        const s = smoke[i]!
        if (t < 0.01 && s < 0.01) continue
        v[i] = v[i]! - (t * 760 + s * 110) * dt
        u[i] = u[i]! + (noise(x * 0.12 + 40, y * 0.1 + time * 3.4) - 0.5) * (t * 2100 + s * 220) * dt
      }
    }

    // Vorticity confinement puts back the small curls the coarse grid smooths away
    for (const i of this.walls) curl[i] = (v[i + 1]! - v[i - 1]! - u[i + w]! + u[i - w]!) * 0.5
    for (let r = 0; r < core.length; r += 3) {
      for (let i = core[r]!, end = core[r + 1]!; i < end; i++) curl[i] = (v[i + 1]! - v[i - 1]! - u[i + w]! + u[i - w]!) * 0.5
    }
    for (let r = 0; r < core.length; r += 3) {
      for (let i = core[r]!, end = core[r + 1]!; i < end; i++) {
        const c = curl[i]!
        if (c < 0.5 && c > -0.5) continue
        const gx = Math.abs(curl[i + 1]!) - Math.abs(curl[i - 1]!)
        const gy = Math.abs(curl[i + w]!) - Math.abs(curl[i - w]!)
        const f = 5 * dt * c / (Math.sqrt(gx * gx + gy * gy) + 0.001)
        u[i] = u[i]! + gy * f
        v[i] = v[i]! - gx * f
      }
    }

    const { un, vn } = this
    const damp = Math.exp(-1.1 * dt)
    const k = dt / cell
    const mx = w - 1.001
    const my = this.h - 1.001
    for (let r = 0; r < runs.length; r += 2) {
      const from = runs[r]!
      const y = Math.floor(from / w)
      for (let i = from, x = from - y * w, end = runs[r + 1]!; i < end; i++, x++) {
        let sx = x - u[i]! * k
        let sy = y - v[i]! * k
        sx = sx < 0 ? 0 : sx > mx ? mx : sx
        sy = sy < 0 ? 0 : sy > my ? my : sy
        const xi = sx | 0
        const yi = sy | 0
        const fx = sx - xi
        const fy = sy - yi
        const j = yi * w + xi
        const ua = u[j]! + (u[j + 1]! - u[j]!) * fx
        const ub = u[j + w]! + (u[j + w + 1]! - u[j + w]!) * fx
        const va = v[j]! + (v[j + 1]! - v[j]!) * fx
        const vb = v[j + w]! + (v[j + w + 1]! - v[j + w]!) * fx
        un[i] = (ua + (ub - ua) * fy) * damp
        vn[i] = (va + (vb - va) * fy) * damp
      }
    }
    this.un = u
    this.vn = v
    u = this.u = un
    v = this.v = vn

    // Pressure projection; solids and their neighbours exchange no flow
    for (let r = 0; r < core.length; r += 3) {
      for (let i = core[r]!, end = core[r + 1]!; i < end; i++) {
        // Burning gas expands, which pushes the flames up and apart
        div[i] = (u[i + 1]! - u[i - 1]! + v[i + w]! - v[i - w]!) * 0.5 - push[i]!
        p[i] = p[i]! * 0.8
      }
    }
    for (let s = 0; s < this.passes; s++) {
      for (let r = 0; r < core.length; r += 3) {
        const end = core[r + 1]!
        let i = core[r]!
        if (core[r + 2]) {
          for (; i < end; i++) {
            const c = p[i]!
            const l = solid[i - 1] ? c : p[i - 1]!
            const rt = solid[i + 1] ? c : p[i + 1]!
            const t = solid[i - w] ? c : p[i - w]!
            const b = solid[i + w] ? c : p[i + w]!
            p[i] = c + ((l + rt + t + b - div[i]!) * 0.25 - c) * 1.5
          }
          continue
        }
        // The same sum, ordered so that a cell waits as little as possible for the one before it
        let l = p[i - 1]!
        for (; i < end; i++) {
          l = l * 0.375 + ((p[i + 1]! + p[i - w]! + p[i + w]! - div[i]!) * 0.375 - p[i]! * 0.5)
          p[i] = l
        }
      }
    }
    let fastest = 0
    for (let r = 0; r < core.length; r += 3) {
      const beside = core[r + 2]
      for (let i = core[r]!, end = core[r + 1]!; i < end; i++) {
        const c = p[i]!
        const du = beside ? (solid[i + 1] ? c : p[i + 1]!) - (solid[i - 1] ? c : p[i - 1]!) : p[i + 1]! - p[i - 1]!
        const dv = beside ? (solid[i + w] ? c : p[i + w]!) - (solid[i - w] ? c : p[i - w]!) : p[i + w]! - p[i - w]!
        const nu = u[i]! - du * 0.5
        const nv = v[i]! - dv * 0.5
        u[i] = nu
        v[i] = nv
        const speed = Math.max(nu, -nu, nv, -nv)
        if (speed > fastest) fastest = speed
      }
    }
    this.fastest = fastest
    push.fill(0)
  }

  /** Tiles that what is marked in `from` can reach within `dt` */
  private reach(from: Uint8Array, dt: number) {
    this.near.fill(0)
    this.spread(from, this.near, Math.max(1, Math.min(4, Math.ceil(this.fastest * dt / (this.cell * HALF)))), 1)
    return this.near
  }

  /** Carries the heat along on its finer grid; it burns off fastest where the noise is thin, which frays the tips */
  private burn(dt: number, time: number, flame: Uint32Array) {
    const { w, h, tw, th, u, v, open, smoke, smokyTiles, hotTiles, heatLeft, flamesPx, inked, frayX, frayU, rowU, rowV } = this
    const W = w * 2
    const H = h * 2
    const src = this.heat
    const dst = this.heatNext
    const k = dt / (this.cell / 2)
    const mx = W - 1.001
    const my = H - 1.001
    const near = this.reach(hotTiles, dt)
    let hot = 0
    hotTiles.fill(0)
    for (let ty = 0; ty < th; ty++) {
      const y0 = ty * TILE
      const y1 = Math.min(H, y0 + TILE)
      for (let tx = 0; tx < tw; tx++) {
        const tile = ty * tw + tx
        const x0 = tx * TILE
        if (!near[tile]) {
          if (!heatLeft[tile]) continue
          heatLeft[tile] = heatLeft[tile]! - 1
          for (let y = y0; y < y1; y++) {
            dst.fill(0, y * W + x0, Math.min(W, x0 + TILE) + y * W)
            flamesPx.fill(0, y * W + x0, Math.min(W, x0 + TILE) + y * W)
          }
          inked.add(x0, y0, x0 + TILE, y1)
          continue
        }
        let last = tx + 1
        while (last < tw && near[ty * tw + last]) last++
        const x1 = Math.min(W, last * TILE)
        heatLeft.fill(2, tile, ty * tw + last)
        inked.add(x0, y0, x1, y1)
        for (let y = y0; y < y1; y++) {
          // The velocity of this row, still one value per coarse column
          const vy = Math.max(0, Math.min(h - 1.001, (y - 0.5) / 2))
          const c0 = vy | 0
          const fv = vy - c0
          const cEnd = Math.min(w - 1, x1 >> 1)
          for (let c = Math.max(0, (x0 - 1) >> 1); c <= cEnd; c++) {
            const j = c0 * w + c
            rowU[c] = u[j]! + (u[j + w]! - u[j]!) * fv
            rowV[c] = v[j]! + (v[j + w]! - v[j]!) * fv
          }
          const border = Math.min(1, (y + 1) / 12)
          const fade = border < 1 ? 1 - (1 - border) * dt * 25 : 1
          const ny = y * 0.07 + time * 9
          const n0 = Math.floor(ny)
          const nf = ny - n0
          const nv = nf * nf * (3 - 2 * nf)
          for (let x = x0, i = y * W + x0; x < x1; x++, i++) {
            const o = open[i]!
            if (o <= 0) {
              dst[i] = 0
              flamesPx[i] = 0
              continue
            }
            const c = x < 1 ? 0 : (x - 1) >> 1
            const cn = c < w - 1 ? c + 1 : c
            const fu = x & 1 ? 0.25 : 0.75
            const du = rowU[c]! + (rowU[cn]! - rowU[c]!) * fu
            const dv = rowV[c]! + (rowV[cn]! - rowV[c]!) * fu
            let sx = x - du * k
            let sy = y - dv * k
            sx = sx < 0 ? 0 : sx > mx ? mx : sx
            sy = sy < 0 ? 0 : sy > my ? my : sy
            const xi = sx | 0
            const yi = sy | 0
            const q = yi * W + xi
            const fx = sx - xi
            const fy = sy - yi
            const q00 = src[q]!
            const q10 = src[q + 1]!
            const q01 = src[q + W]!
            const q11 = src[q + W + 1]!
            const a = q00 + (q10 - q00) * fx
            let t = a + (q01 + (q11 - q01) * fx - a) * fy
            if (t < 0.004) {
              dst[i] = 0
              flamesPx[i] = 0
              continue
            }
            const at = frayX[x]! + n0 * 57
            const h00 = HASH[at & 1023]!
            const h10 = HASH[(at + 1) & 1023]!
            const h01 = HASH[(at + 57) & 1023]!
            const h11 = HASH[(at + 58) & 1023]!
            const nu = frayU[x]!
            const fray = h00 + (h10 - h00) * nu + (h01 - h00) * nv + (h00 - h10 - h01 + h11) * nu * nv
            const was = t
            // Heat that rolls sideways cools faster, which keeps the tips pointed instead of mushrooming
            const roll = Math.min(1, Math.abs(du) / (Math.abs(dv) + 40))
            t = Math.max(0, t - dt * (0.45 + 2.4 * fray * fray) * (0.7 + 0.5 * t) * (1 + 1.8 * roll * roll)) * fade
            // The last of the heat leaves as smoke
            if (was < 0.2 && x & 1 && y & 1) {
              const s = (y >> 1) * w + (x >> 1)
              smoke[s] = Math.min(1, smoke[s]! + (was - t) * 0.5)
              smokyTiles[ty * tw + (x >> 3)] = 1
            }
            if (t > hot) hot = t
            if (o < 1) t *= 1 - (1 - o) * 0.5
            dst[i] = t
            if (t > 0) hotTiles[ty * tw + (x >> 3)] = 1
            const heat = t * 210
            flamesPx[i] = t < 0.01 ? 0 : flame[heat > LUT - 1 ? LUT - 1 : heat | 0]!
          }
        }
        tx = last - 1
      }
    }
    this.heat = dst
    this.heatNext = src
    this.hot = hot
  }

  /** Carries the smoke along and paints it */
  private drift(dt: number, grey: Uint32Array) {
    const { w, h, tw, th, u, v, solid, smokyTiles, smokeLeft, hazePx, hazed } = this
    const src = this.smoke
    const dst = this.smokeNext
    const damp = Math.exp(-1.5 * dt)
    const k = dt / this.cell
    const mx = w - 1.001
    const my = h - 1.001
    const near = this.reach(smokyTiles, dt)
    let smoky = 0
    smokyTiles.fill(0)
    for (let tile = 0; tile < tw * th; tile++) {
      if (!near[tile] && !smokeLeft[tile]) continue
      const x0 = (tile % tw) * HALF
      const x1 = Math.min(w, x0 + HALF)
      const y0 = Math.floor(tile / tw) * HALF
      const y1 = Math.min(h, y0 + HALF)
      hazed.add(x0, y0, x1, y1)
      if (!near[tile]) {
        smokeLeft[tile] = smokeLeft[tile]! - 1
        for (let y = y0; y < y1; y++) {
          dst.fill(0, y * w + x0, y * w + x1)
          hazePx.fill(0, y * w + x0, y * w + x1)
        }
        continue
      }
      smokeLeft[tile] = 2
      let most = 0
      for (let y = y0; y < y1; y++) {
        // Fades out near the top so nothing is cut off
        const fade = Math.min(1, y / 14) * 200
        for (let x = x0, i = y * w + x0; x < x1; x++, i++) {
          if (solid[i]) {
            dst[i] = hazePx[i] = 0
            continue
          }
          let sx = x - u[i]! * k
          let sy = y - v[i]! * k
          sx = sx < 0 ? 0 : sx > mx ? mx : sx
          sy = sy < 0 ? 0 : sy > my ? my : sy
          const xi = sx | 0
          const yi = sy | 0
          const fx = sx - xi
          const j = yi * w + xi
          const a = src[j]! + (src[j + 1]! - src[j]!) * fx
          const b = src[j + w]! + (src[j + w + 1]! - src[j + w]!) * fx
          const s = (a + (b - a) * (sy - yi)) * damp
          dst[i] = s
          if (s > most) most = s
          hazePx[i] = s < 0.01 ? 0 : grey[Math.min(LUT - 1, (s * fade) | 0)]!
        }
      }
      if (most > 0.01) smokyTiles[tile] = 1
      if (most > smoky) smoky = most
    }
    this.smoke = dst
    this.smokeNext = src
    this.smoky = smoky
  }

  /** Puts what changed on the older of the two pictures, which becomes the latest */
  private shoot() {
    this.shots.reverse()
    const [now] = this.shots
    const send = (to: HTMLCanvasElement, img: ImageData, area: Area, before: Area) => {
      const x0 = Math.min(area.x0, before.x0)
      const y0 = Math.min(area.y0, before.y0)
      const x1 = Math.min(img.width, Math.max(area.x1, before.x1))
      const y1 = Math.min(img.height, Math.max(area.y1, before.y1))
      if (x1 > x0 && y1 > y0) to.getContext('2d')!.putImageData(img, 0, 0, x0, y0, x1 - x0, y1 - y0)
      before.reset()
    }
    send(now.flames, this.flamesImg, this.inked, this.inkedBefore)
    send(now.haze, this.hazeImg, this.hazed, this.hazedBefore)
    ;[this.inked, this.inkedBefore] = [this.inkedBefore, this.inked]
    ;[this.hazed, this.hazedBefore] = [this.hazedBefore, this.hazed]
  }

  get haze() {
    return this.shots[0].haze
  }

  /** The flames `part` of the way from the step before to the latest one */
  flames(part: number) {
    const [now, before] = this.shots
    if (part > 0.98) return now.flames
    this.blend ??= sheet(this.w * 2, this.h * 2)
    const ctx = this.blend.getContext('2d')!
    ctx.globalCompositeOperation = 'copy'
    ctx.globalAlpha = 1 - part
    ctx.drawImage(before.flames, 0, 0)
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = part
    ctx.drawImage(now.flames, 0, 0)
    return this.blend
  }
}
