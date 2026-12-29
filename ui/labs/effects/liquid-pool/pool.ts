import { clamp, randomFrom, smooth, TAU, type Random } from './math'

/** Size of the control and its corner radii: top left, top right, bottom right, bottom left */
export interface Basin { w: number, h: number, r: [number, number, number, number] }

export interface Flow {
  /** Seconds the pool takes to fill a control of 200 by 200 */
  time: number
  /** Puddles that well up beside the first, per 10,000 px² */
  puddles: number
  /** Strength of the waves */
  waves: number
}

interface Spring { x: number, y: number, at: number, size: number }

/** How fast the edge gives way to surface tension, per second */
const PULL = 130
const MOST = 9000
/** Nodes in the lighter version, and how much wider they lie on a small control */
const MOST_LIGHT = 4000
const WIDER = 1.4

/** Distance to the edge of the control, negative outside it */
function inset({ w, h, r }: Basin, x: number, y: number) {
  const px = x - w / 2
  const py = y - h / 2
  const k = r[py < 0 ? px < 0 ? 0 : 1 : px < 0 ? 3 : 2]
  const qx = Math.abs(px) - w / 2 + k
  const qy = Math.abs(py) - h / 2 + k
  return k - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0)
}

/**
 * A film of heavy liquid on a grid. `wet` is 0 on dry ground and 1 in the pool; its edge moves by surface
 * tension and by a pressure that keeps the volume at what was poured. Waves run over the wet part and
 * bounce off its edge. With a level it is a tank seen from the side: columns of liquid that slosh.
 */
export class Pool {
  readonly cell: number
  readonly nx: number
  readonly ny: number
  /** Per node, for the shader: distance to the pool's edge in px (negative when dry) and height of the waves in px */
  readonly field: Float32Array
  /** Largest distance in `field` */
  readonly most: number
  /** Width of the edge in px */
  private soft: number
  private wet: Float32Array
  private was: Float32Array
  private lift: Float32Array
  private speed: Float32Array
  private far: Float32Array
  private cells: Int32Array
  private links: Int32Array
  private outside: Int32Array
  /** How many sides of a node are wall */
  private walls: Uint8Array
  private shore: Float32Array
  private next: Int32Array
  private springs: Spring[] = []
  private rnd: Random
  private goal: 'full' | 'empty' | 'level' = 'empty'
  private clock = 0
  private span = 1
  private from = 0
  private hole = { x: 0, y: 0, reach: 1 }
  private flow: Flow = { time: 0.9, puddles: 1, waves: 1 }
  private rise: Float32Array
  private flux: Float32Array
  private level = 0
  /** Height still to run in, in px, and how fast it does */
  private owed = 0
  private rate = 0
  private pace = 5
  private mouth = 0
  /** Share of the control under liquid */
  have = 0
  moving = false

  /** `light` for a slow device: a coarser grid */
  constructor(readonly basin: Basin, seed: number, light = false) {
    const { w, h } = basin
    this.rnd = randomFrom(seed)
    this.cell = Math.max((h < 40 ? 2 : 2.6) * (light ? WIDER : 1), Math.sqrt(w * h / (light ? MOST_LIGHT : MOST)))
    this.soft = this.cell * 1.3
    this.most = this.soft * 6
    const nx = this.nx = Math.ceil(w / this.cell) + 1
    const ny = this.ny = Math.ceil(h / this.cell) + 1
    const n = nx * ny
    this.field = new Float32Array(n * 2)
    this.wet = new Float32Array(n)
    this.was = new Float32Array(n)
    this.lift = new Float32Array(n)
    this.speed = new Float32Array(n)
    this.far = new Float32Array(n)
    this.shore = new Float32Array((nx + 2) * (ny + 2))
    this.next = new Int32Array((nx + 2) * (ny + 2) * 2)
    this.rise = new Float32Array(nx)
    this.flux = new Float32Array(nx + 1)

    const inside = new Uint8Array(n)
    const list: number[] = []
    for (let i = 0; i < n; i++) {
      if (inset(basin, i % nx * this.cell, Math.floor(i / nx) * this.cell) < -0.35 * this.cell) continue
      inside[i] = 1
      list.push(i)
    }
    this.cells = Int32Array.from(list)
    // A wall counts as a neighbour that is just as high, so liquid stands against it and waves come back
    this.links = new Int32Array(list.length * 4)
    list.forEach((i, k) => {
      const x = i % nx
      this.links[k * 4] = x > 0 && inside[i - 1] ? i - 1 : i
      this.links[k * 4 + 1] = x < nx - 1 && inside[i + 1] ? i + 1 : i
      this.links[k * 4 + 2] = i >= nx && inside[i - nx] ? i - nx : i
      this.links[k * 4 + 3] = i < n - nx && inside[i + nx] ? i + nx : i
    })
    this.walls = Uint8Array.from(list, (i, k) => [0, 1, 2, 3].filter(e => this.links[k * 4 + e] === i).length)
    // Nodes in the cut-off corners copy the nearest one inside, which keeps the picture smooth up to the edge
    const pairs: number[] = []
    const queue = [...list]
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q]!
      const x = i % nx
      for (const j of [x > 0 ? i - 1 : -1, x < nx - 1 ? i + 1 : -1, i - nx, i + nx]) {
        if (j < 0 || j >= n || inside[j]) continue
        inside[j] = 1
        pairs.push(j, i)
        queue.push(j)
      }
    }
    this.outside = Int32Array.from(pairs)
    this.write()
  }

  reseed(seed: number) {
    this.rnd = randomFrom(seed)
  }

  /** Full, dry or at a level at once */
  set(share: number, level = false) {
    this.springs.length = 0
    this.moving = false
    this.lift.fill(0)
    this.speed.fill(0)
    this.flux.fill(0)
    this.goal = level ? 'level' : share ? 'full' : 'empty'
    this.level = share
    this.owed = this.rate = 0
    this.wet.fill(share ? 1 : 0)
    if (level) {
      this.rise.fill(this.heightOf(share))
      this.surface(0)
    }
    this.have = share
    this.write()
  }

  /** Takes over what another pool at rest holds */
  take(old: Pool) {
    this.set(old.goal === 'level' ? old.level : old.have, old.goal === 'level')
  }

  /** Wells up at a point and in a few other places, and spreads until the control is full */
  fill(x: number, y: number, flow: Flow) {
    const { w, h } = this.basin
    this.start('full', flow)
    this.from = this.have
    const size = Math.min(9, 3 + h * 0.09)
    this.springs = [{ x: clamp(x, size, w - size), y: clamp(y, size, h - size), at: 0, size }]
    const count = Math.min(7, Math.round(w * h / 10_000 * flow.puddles + Math.min(1, w / h / 4)))
    for (let i = 0; i < count; i++) {
      // Of a few random places the one furthest from the others
      let best: Spring | undefined
      let room = -1
      for (let k = 0; k < 7; k++) {
        const edge = Math.min(size * 1.8, h / 2)
        const p = { x: edge + this.rnd() * (w - edge * 2), y: edge + this.rnd() * (h - edge * 2), at: (0.1 + 0.3 * (i + this.rnd()) / count) * this.span, size: size * (0.65 + 0.35 * this.rnd()) }
        const near = Math.min(...this.springs.map(s => Math.hypot(s.x - p.x, s.y - p.y)))
        if (near > room) [best, room] = [p, near]
      }
      if (best && room > size * 3) this.springs.push(best)
    }
  }

  /** Draws back to a point and drains away there */
  drain(x: number, y: number, flow: Flow) {
    const { w, h } = this.basin
    this.start('empty', flow)
    this.springs.length = 0
    this.hole = { x, y, reach: 0 }
    const beads = Array.from({ length: Math.min(4, Math.round(w * h / 16_000 * flow.puddles)) }, () => ({ x: (0.1 + 0.8 * this.rnd()) * w, y: (0.15 + 0.7 * this.rnd()) * h, r: 9 + this.rnd() * 8 }))
    const turn = this.rnd() * TAU
    for (const i of this.cells) {
      const px = i % this.nx * this.cell
      const py = Math.floor(i / this.nx) * this.cell
      let d = Math.hypot(px - x, py - y)
      const a = Math.atan2(py - y, px - x)
      d *= 1 + 0.07 * Math.sin(a * 2 + turn) + 0.05 * Math.sin(a * 3 - turn * 2)
      // Here and there a bead stays behind for a moment
      for (const b of beads) d *= 1 - 0.34 * Math.exp(-((px - b.x) ** 2 + (py - b.y) ** 2) / (b.r * b.r))
      this.far[i] = d
      this.hole.reach = Math.max(this.hole.reach, d)
    }
  }

  /** Between dry and full: a pool that spreads or drains, which has no level yet */
  get between() {
    return this.goal !== 'level' && this.moving && this.have > 0.001 && this.have < 0.999
  }

  /** Lets liquid in or out until the surface is at this level, 0–1 */
  pourTo(level: number, x: number | undefined, flow: Flow) {
    if (this.goal !== 'level') {
      this.level = this.have > 0.5 ? 1 : 0
      this.rise.fill(this.heightOf(this.level))
      this.flux.fill(0)
      this.owed = this.rate = 0
    }
    // Changes in quick succession are a drag, which the surface has to keep up with
    const dragged = this.goal === 'level' && this.moving && this.clock < 0.12
    if (x !== undefined || !this.owed) this.mouth = x ?? this.basin.w * (0.18 + 0.12 * this.rnd())
    this.owed += this.heightOf(level) - this.heightOf(this.level)
    this.level = level
    this.start('level', flow)
    this.pace = Math.max(5.5 / this.span, dragged ? 14 : 0)
  }

  private start(goal: Pool['goal'], flow: Flow) {
    const { w, h } = this.basin
    this.goal = goal
    this.flow = flow
    this.clock = 0
    this.span = flow.time * clamp(Math.sqrt(Math.sqrt(w * h) / 200), 0.5, 1.35)
    this.moving = true
  }

  /** Pushes the surface in at a point, which sends a ring out */
  poke(x: number, y: number, force: number) {
    const s = Math.min(9, this.basin.h * 0.2)
    let any = false
    for (const i of this.cells) {
      if (this.wet[i]! < 0.5) continue
      const d = ((i % this.nx * this.cell - x) ** 2 + (Math.floor(i / this.nx) * this.cell - y) ** 2) / (s * s)
      if (d > 9) continue
      any = true
      this.speed[i]! -= force * 95 * (1 - d * 0.5) * Math.exp(-d)
    }
    if (any) this.moving = true
  }

  private heightOf(level: number) {
    const { h } = this.basin
    return level <= 0 ? -this.soft * 5 : level >= 1 ? h + this.soft * 6 : level * h
  }

  /** Columns that pass liquid on to their neighbours; the walls let nothing through */
  private slosh(dt: number) {
    const { rise, flux, nx, cell, basin: { w } } = this
    const pace = clamp(w / 0.75, 130, 460)
    this.rate += dt * this.pace * (this.pace * this.owed - 2 * this.rate)
    const inflow = this.rate * dt
    this.owed -= inflow
    const wide = Math.max(18, w * 0.16)
    let sum = 0
    for (let i = 0; i < nx; i++) sum += Math.exp(-(((i * cell - this.mouth) / wide) ** 2))
    const local = 0.3 * inflow * nx / sum
    for (let i = 0; i < nx; i++) rise[i]! += 0.7 * inflow + local * Math.exp(-(((i * cell - this.mouth) / wide) ** 2))
    const fade = Math.exp(-dt * 2.7)
    for (let i = 1; i < nx; i++) flux[i] = (flux[i]! - pace * pace * dt * (rise[i]! - rise[i - 1]!) / cell) * fade
    let most = 0
    for (let i = 0; i < nx; i++) {
      const gain = -(flux[i + 1]! * (i < nx - 1 ? 1 : 0) - flux[i]!) / cell
      rise[i]! += gain * dt
      most = Math.max(most, Math.abs(gain))
    }
    return Math.abs(this.owed) > 0.3 || Math.abs(this.rate) > 1.2 || most > 1.2
  }

  /** The wet part below the surface of the columns */
  private surface(dt: number) {
    const { rise, nx, cell, soft, basin: { h } } = this
    const push = dt ? 7 * this.flow.waves : 0
    let sum = 0
    for (const i of this.cells) {
      const x = i % nx
      const slope = (rise[Math.min(nx - 1, x + 1)]! - rise[Math.max(0, x - 1)]!) / (2 * cell)
      const d = (Math.floor(i / nx) * cell - (h - rise[x]!)) / Math.sqrt(1 + slope * slope)
      const wet = 1 / (1 + Math.exp(-clamp(d / soft, -30, 30)))
      this.speed[i]! -= push * (wet - this.wet[i]!)
      this.wet[i] = wet
      sum += wet
    }
    this.have = sum / this.cells.length
  }

  /** Runs the liquid for `dt` seconds; false once it has come to rest */
  step(dt: number) {
    if (!this.moving) return false
    const { cells, links, wet, was, lift, speed, soft, cell, flow } = this
    const pace = Math.min(270, 0.62 * cell * 200)
    const steps = Math.max(1, Math.ceil(dt * 200))
    const t = dt / steps
    const tension = PULL * soft * soft / (cell * cell)
    const inner = Math.ceil(t * (tension * 4 + PULL) / 0.8)
    const count = cells.length
    let working = false
    for (let s = 0; s < steps; s++) {
      this.clock += t
      if (this.goal === 'level') {
        working = this.slosh(t)
        this.surface(t)
      }
      else {
        working = this.goal === 'full' ? this.have < 0.9995 : this.have > 0.0008
        if (working) {
          was.set(wet)
          for (let k = 0; k < inner; k++) this.creep(t / inner, tension)
          // Where liquid runs in fast it is drawn from the pool beside it, which starts a wave
          const draw = 9 * flow.waves
          let mean = 0
          for (let k = 0; k < count; k++) mean += wet[cells[k]!]! - was[cells[k]!]!
          mean /= count
          for (let k = 0; k < count; k++) {
            const i = cells[k]!
            speed[i]! -= draw * (wet[i]! - was[i]! - mean) * wet[i]!
          }
        }
        else if (this.goal === 'full') wet.fill(1)
        else {
          wet.fill(0)
          lift.fill(0)
          speed.fill(0)
        }
        if (!working) this.have = this.goal === 'full' ? 1 : 0
      }
      const c2 = pace * pace / (cell * cell)
      const thick = 26
      const fade = Math.exp(-t * 3.1)
      for (let k = 0; k < count; k++) {
        const i = cells[k]!
        if (wet[i]! < 0.01) {
          speed[i] = 0
          continue
        }
        let push = 0
        let drag = 0
        for (let e = k * 4; e < k * 4 + 4; e++) {
          const j = links[e]!
          const open = wet[j]!
          push += open * (lift[j]! - lift[i]!)
          drag += open * (speed[j]! - speed[i]!)
        }
        speed[i] = (speed[i]! + t * (c2 * push + thick * drag - 22 * lift[i]!)) * fade
      }
      for (let k = 0; k < count; k++) {
        const i = cells[k]!
        lift[i] = wet[i]! < 0.01 ? 0 : lift[i]! + t * speed[i]!
      }
    }
    let most = 0
    for (let k = 0; k < count; k++) most = Math.max(most, Math.abs(speed[cells[k]!]!) * 0.06 + Math.abs(lift[cells[k]!]!))
    this.moving = working || most > 0.045
    if (!this.moving) {
      lift.fill(0)
      speed.fill(0)
    }
    this.write()
    return this.moving
  }

  /** One small step of the edge: surface tension, and pressure towards the poured volume */
  private creep(t: number, tension: number) {
    const { cells, links, walls, wet, field, far, soft, cell, nx, hole } = this
    const full = this.goal === 'full'
    const p = this.clock / this.span
    // Mercury does not wet a wall, so its edge arrives there rounded
    const shun = full ? 0.55 * cell / soft * clamp(1.6 * (1 - p)) : 0.4 * cell / soft
    let drive = 0
    let reach = 0
    if (full) drive = clamp((this.from + (1.02 - this.from) * smooth(-0.12, 1, p) - this.have) * 14, -0.6, 0.94)
    else reach = hole.reach * (1 - 1.12 * smooth(-0.15, 1, p))
    let sum = 0
    for (let k = 0; k < cells.length; k++) {
      const i = cells[k]!
      const v = wet[i]!
      const e = k * 4
      const bend = wet[links[e]!]! + wet[links[e + 1]!]! + wet[links[e + 2]!]! + wet[links[e + 3]!]! - 4 * v - walls[k]! * shun * v * (1 - v)
      let local = drive
      let gain = 0
      if (!full) {
        const over = reach - far[i]!
        local = clamp(over / (soft * 3), -0.94, 0.5)
        if (over < 0) gain = -Math.min(1, -over / (soft * 4)) * 26 * v
      }
      field[i * 2] = Math.max(0, Math.min(1, v + t * (tension * bend + PULL * v * (1 - v) * (2 * v - 1 + local) + gain)))
    }
    if (full) {
      for (const s of this.springs) {
        const age = this.clock - s.at
        if (age < 0 || age > 0.14) continue
        const span = Math.ceil(s.size * 2.2 / cell)
        const cx = Math.round(s.x / cell)
        const cy = Math.round(s.y / cell)
        for (let y = Math.max(0, cy - span); y <= Math.min(this.ny - 1, cy + span); y++) {
          for (let x = Math.max(0, cx - span); x <= Math.min(nx - 1, cx + span); x++) {
            const i = y * nx + x
            const g = Math.exp(-((x * cell - s.x) ** 2 + (y * cell - s.y) ** 2) / (s.size * s.size))
            field[i * 2] = Math.min(1, field[i * 2]! + t * 90 * g * (1 - field[i * 2]!))
            this.speed[i]! += t * 600 * g * this.flow.waves * (1 - age / 0.14)
          }
        }
      }
    }
    for (let k = 0; k < cells.length; k++) {
      const i = cells[k]!
      sum += wet[i] = field[i * 2]!
    }
    this.have = sum / cells.length
  }

  private write() {
    const { cells, outside, wet, lift, field, soft, most } = this
    for (let k = 0; k < cells.length; k++) {
      const i = cells[k]!
      const v = wet[i]!
      field[i * 2] = v < 1e-4 ? -most : v > 1 - 1e-4 ? most : clamp(soft * Math.log(v / (1 - v)), -most, most)
      field[i * 2 + 1] = lift[i]!
    }
    for (let k = 0; k < outside.length; k += 2) {
      field[outside[k]! * 2] = field[outside[k + 1]! * 2]!
      field[outside[k]! * 2 + 1] = field[outside[k + 1]! * 2 + 1]!
    }
  }

  /** Where the pool begins, in px from the top of the control */
  get top() {
    if (this.goal !== 'level') return 0
    return clamp(this.basin.h - this.rise.reduce((a, b) => a + b, 0) / this.nx, 0, this.basin.h)
  }

  /** Whether the pool covers a point */
  covers(x: number, y: number) {
    const i = clamp(Math.round(y / this.cell), 0, this.ny - 1) * this.nx + clamp(Math.round(x / this.cell), 0, this.nx - 1)
    return this.field[i * 2]! > 0
  }

  /** Outline of the pool as an SVG path, in px from the control's top left moved by `dx`, `dy` */
  outline(dx: number, dy: number) {
    const { nx, ny, cell, field, shore, next } = this
    const mx = nx + 2
    const my = ny + 2
    // The same smoothing as the shader's, so both agree on where the edge runs
    shore.fill(-1)
    for (let y = 0; y < ny; y++) {
      const here = y * nx
      const up = y ? -nx : 0
      const down = y < ny - 1 ? nx : 0
      const row = (y + 1) * mx + 1
      // Sums of three nodes above each other, which move along the row
      const sum = (x: number) => field[(here + up + x) * 2]! + 4 * field[(here + x) * 2]! + field[(here + down + x) * 2]!
      let before = sum(0)
      let at = before
      for (let x = 0; x < nx; x++) {
        const after = x < nx - 1 ? sum(x + 1) : at
        shore[row + x] = (before + 4 * at + after) / 36 || 1e-6
        before = at
        at = after
      }
    }
    // Each side of a cell that the edge crosses points to the next one, with the pool on the same hand
    next.fill(-1)
    const starts: number[] = []
    for (let y = 0; y < my - 1; y++) {
      for (let x = 0; x < mx - 1; x++) {
        const i = y * mx + x
        const a = shore[i]! > 0
        const b = shore[i + 1]! > 0
        const c = shore[i + mx + 1]! > 0
        const d = shore[i + mx]! > 0
        if (a === b && b === c && c === d) continue
        const top = i * 2
        const left = i * 2 + 1
        const bottom = (i + mx) * 2
        const right = (i + 1) * 2 + 1
        starts.push(i * 2, i * 2 + 1)
        const sides = [[a, b, top], [b, c, right], [c, d, bottom], [d, a, left]] as const
        const out = sides.filter(s => s[0] && !s[1])
        const back = sides.filter(s => !s[0] && s[1])
        if (out.length === 1) next[out[0]![2]] = back[0]![2]
        else {
          // Opposite corners are wet: they touch when the middle is wet too
          const joined = shore[i]! + shore[i + 1]! + shore[i + mx]! + shore[i + mx + 1]! > 0
          for (const o of out) {
            const at = sides.indexOf(o)
            next[o[2]] = sides[(at + (joined ? 1 : 3)) % 4]![2]
          }
        }
      }
    }
    let path = ''
    for (const first of starts) {
      if (next[first]! < 0) continue
      let at = first
      let pen = 'M'
      while (next[at]! >= 0) {
        const i = at >> 1
        const down = at & 1
        const p = shore[i]!
        const t = p / (p - shore[down ? i + mx : i + 1]!)
        path += `${pen}${((i % mx - 1 + (down ? 0 : t)) * cell + dx).toFixed(1)} ${((Math.floor(i / mx) - 1 + (down ? t : 0)) * cell + dy).toFixed(1)}`
        pen = 'L'
        const to = next[at]!
        next[at] = -1
        at = to
      }
      path += 'Z'
    }
    return path
  }
}
