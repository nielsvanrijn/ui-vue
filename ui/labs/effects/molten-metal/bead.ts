/** Px per second of long waves on a bead of normal size */
const SPEED = 185
/** Cells kept free around the bead, for the filter that reads the grid */
const EDGE = 2
/** Surface tension against gravity, in cells squared: stiffens short waves, which makes them run ahead */
const TENSION = 1.7

export interface Finger { x: number, y: number, depth: number, reach: number }

/**
 * A bead of liquid with a pinned edge, on a small grid. The rest shape is a membrane that sags under its own
 * weight. On top of it runs a thin layer driven by gravity, surface tension and the finger's pressure: every
 * force enters as a flow between neighbours, so the volume stays the same and waves reflect off the edge.
 */
export class Bead {
  /** Cells across and down, and their size in px */
  readonly nx: number
  readonly ny: number
  readonly cell: number
  /** Width in px of the rounded rim */
  readonly rim: number
  /** Height of the dome in px */
  readonly dome: number
  /** Per cell: rest shape divided by the distance to the edge, and the height of the wave in px */
  readonly data: Float32Array
  /** Counts its changes */
  turn = 0
  /** Without any wave */
  flat = true
  /** Middle of each active cell */
  private readonly px: Float32Array
  private readonly py: Float32Array
  /** Four neighbours per active cell; the edge points back at the cell itself */
  private readonly near: Int32Array
  private readonly fill: Int32Array
  private readonly height: Float32Array
  private speed: Float32Array
  private next: Float32Array
  private readonly force: Float32Array
  private readonly push: Float32Array

  /** Half the width and height and the corner radius, in px */
  constructor(readonly hw: number, readonly hh: number, readonly r: number) {
    const least = Math.min(hw, hh)
    this.cell = Math.max(1.5, Math.min(6, least / 12), hw / 80, hh / 80)
    this.nx = Math.ceil(hw * 2 / this.cell) + EDGE * 2
    this.ny = Math.ceil(hh * 2 / this.cell) + EDGE * 2
    this.rim = Math.min(r, least * 0.62)
    this.dome = Math.min(least * 0.62, 21)
    const { nx, ny } = this
    const all = nx * ny
    const inside = new Float32Array(all)
    const index = new Int32Array(all).fill(-1)
    const cells: number[] = []
    for (let i = 0; i < all; i++) {
      const [x, y] = this.place(i)
      inside[i] = this.depth(x, y)
      if (inside[i]! > 0) {
        index[i] = cells.length
        cells.push(i)
      }
    }
    const n = cells.length
    this.px = Float32Array.from(cells, c => this.place(c)[0])
    this.py = Float32Array.from(cells, c => this.place(c)[1])
    this.near = new Int32Array(n * 4)
    const steps = [-1, 1, -nx, nx]
    cells.forEach((cell, i) => steps.forEach((s, j) => {
      const other = index[cell + s]!
      this.near[i * 4 + j] = other < 0 ? i : other
    }))
    this.height = new Float32Array(n)
    this.speed = new Float32Array(n)
    this.force = new Float32Array(n)
    this.push = new Float32Array(n)
    this.next = new Float32Array(n)
    this.fill = new Int32Array(all)
    for (let i = 0; i < all; i++) this.fill[i] = index[i]! >= 0 ? index[i]! : this.closest(i, index)
    this.data = new Float32Array(all * 2)
    this.rest(cells, index, inside)
  }

  private place(i: number): [number, number] {
    const { nx, ny, cell } = this
    return [(i % nx + 0.5 - nx / 2) * cell, (Math.floor(i / nx) + 0.5 - ny / 2) * cell]
  }

  /** Distance to the edge, positive inside */
  private depth(x: number, y: number) {
    const qx = Math.abs(x) - this.hw + this.r
    const qy = Math.abs(y) - this.hh + this.r
    return this.r - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0)
  }

  private closest(i: number, index: Int32Array) {
    const x = i % this.nx
    const y = Math.floor(i / this.nx)
    for (let reach = 1; ; reach++) {
      let best = -1
      let least = Infinity
      for (let v = Math.max(0, y - reach); v <= Math.min(this.ny - 1, y + reach); v++) {
        for (let u = Math.max(0, x - reach); u <= Math.min(this.nx - 1, x + reach); u++) {
          const far = (u - x) ** 2 + (v - y) ** 2
          const found = index[v * this.nx + u]!
          if (found >= 0 && far < least) [best, least] = [found, far]
        }
      }
      if (best >= 0) return best
    }
  }

  /** Solves the sagging membrane by relaxation; the edge lies between cells, where the height passes zero */
  private rest(cells: number[], index: Int32Array, inside: Float32Array) {
    const { cell, nx } = this
    const n = cells.length
    const sag = Math.min(Math.min(this.hw, this.hh) * 0.3, 15)
    const pull = (cell / sag) ** 2
    const u = new Float32Array(n)
    const wall = new Float32Array(n)
    const links = new Int32Array(n * 4)
    cells.forEach((c, i) => [-1, 1, -nx, nx].forEach((s, j) => {
      links[i * 4 + j] = index[c + s]!
      if (index[c + s]! < 0) wall[i]! += Math.min(3, -inside[c + s]! / Math.max(inside[c]!, cell * 0.2))
    }))
    for (let turn = 0; turn < 220; turn++) {
      for (let i = 0; i < n; i++) {
        let sum = pull
        for (let j = i * 4; j < i * 4 + 4; j++) if (links[j]! >= 0) sum += u[links[j]!]!
        u[i]! += 1.75 * (sum / (4 + pull + wall[i]!) - u[i]!)
      }
    }
    let top = 0
    for (const v of u) top = Math.max(top, v)
    const { rim } = this
    // Next to the edge both are too small to divide; there the quotient carries on from the cells further in
    const loose: number[] = []
    const shape = u.map((v, i) => {
      const d = inside[cells[i]!]!
      if (d < cell * 1.6) loose.push(i)
      return v / top / (d < rim ? Math.max(d, cell * 0.5) * (1 - Math.max(d, cell * 0.5) / (2 * rim)) : rim / 2)
    })
    const { near } = this
    for (let turn = 0; turn < 30; turn++) {
      for (const i of loose) shape[i] = (shape[near[i * 4]!]! + shape[near[i * 4 + 1]!]! + shape[near[i * 4 + 2]!]! + shape[near[i * 4 + 3]!]!) / 4
    }
    for (let i = 0; i < this.fill.length; i++) this.data[i * 2] = shape[this.fill[i]!]!
  }

  /** Gives the surface a tap: `amount` px per second, `reach` px wide */
  touch(x: number, y: number, amount: number, reach: number) {
    const { px, py, speed, push } = this
    let sum = 0
    for (let i = 0; i < px.length; i++) sum += push[i] = Math.exp(-((px[i]! - x) ** 2 + (py[i]! - y) ** 2) / (reach * reach))
    const mean = sum / px.length
    this.flat = false
    for (let i = 0; i < px.length; i++) speed[i]! -= (push[i]! - mean) * amount
  }

  /** Moves the liquid on by `dt` seconds and returns how much still goes on, in px */
  step(dt: number, finger: Finger, loss: number) {
    const { px, py, near, height, push, force, cell } = this
    const n = px.length
    const gravity = SPEED * SPEED
    this.turn++
    this.flat = false
    push.fill(0)
    if (finger.depth) {
      for (let i = 0; i < n; i++) {
        push[i] = finger.depth * gravity * Math.exp(-((px[i]! - finger.x) ** 2 + (py[i]! - finger.y) ** 2) / (finger.reach * finger.reach))
      }
    }
    const steps = Math.max(1, Math.ceil(dt * SPEED / cell * Math.sqrt(8 + 64 * TENSION) / 1.5))
    const s = dt / steps
    const flow = s / (cell * cell)
    const keep = Math.exp(-loss * s)
    // Friction inside the liquid takes out the short waves first
    const drag = Math.min(cell * cell * 40, 95) * flow
    for (let k = 0; k < steps; k++) {
      const { speed, next } = this
      for (let i = 0; i < n; i++) {
        const j = i * 4
        const bend = height[near[j]!]! + height[near[j + 1]!]! + height[near[j + 2]!]! + height[near[j + 3]!]! - 4 * height[i]!
        force[i] = gravity * (height[i]! - TENSION * bend) + push[i]!
      }
      for (let i = 0; i < n; i++) {
        const j = i * 4
        const a = near[j]!
        const b = near[j + 1]!
        const c = near[j + 2]!
        const d = near[j + 3]!
        next[i] = speed[i]! * keep
          + (force[a]! + force[b]! + force[c]! + force[d]! - 4 * force[i]!) * flow
          + (speed[a]! + speed[b]! + speed[c]! + speed[d]! - 4 * speed[i]!) * drag
      }
      for (let i = 0; i < n; i++) height[i]! += next[i]! * s
      this.speed = next
      this.next = speed
    }
    let most = 0
    for (let i = 0; i < n; i++) most = Math.max(most, Math.abs(height[i]!), Math.abs(this.speed[i]!) * 0.02)
    return most
  }

  /** Copies the wave into the picture for the shader */
  show() {
    for (let i = 0; i < this.fill.length; i++) this.data[i * 2 + 1] = this.height[this.fill[i]!]!
    return this.data
  }

  still() {
    this.height.fill(0)
    this.speed.fill(0)
    this.turn++
    this.flat = true
  }
}
