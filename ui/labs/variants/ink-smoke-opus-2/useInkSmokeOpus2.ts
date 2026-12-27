import type { MaybeRefOrGetter, Ref } from 'vue'
import { clamp, distance, edgeAt, nearestEdge, rand, smooth, TAU, useInkHost, type Burst, type Engine, type InkOptions, type Subject } from './host'
import { circle, eddies, Film, LEAN_X, LEAN_Y, Sheet, wind } from './silk'

const LIFE = { drop: 2.7, swirl: 3.1, vanish: 3.6 }
const DISSOLVE = 1
/** Width of the soft front that eats the element, in px */
const FRONT = 70
/** Radius of the drop as it lands */
const DROP = 6
const WIND_UP = 1.1
const RIBBON = 25

interface Bloom {
  kind: 'drop' | 'vanish'
  s: Subject
  sheet: Sheet
  area: number
  age: number
  seed: number
  power: number
  /** Canvas position it started from */
  x: number
  y: number
  /** Vortex ring that opens the drop */
  ring: number
  depth: number
}

/** A ribbon drawn out behind a moving source */
interface Ribbon {
  kind: 'swirl' | 'wisp'
  s: Subject
  sheet: Sheet
  age: number
  seed: number
  power: number
  from: number
  /** Seconds since the newest row was let go */
  gap: number
  gone: boolean
}

const point = { x: 0, y: 0, nx: 0, ny: 0 }
const wobble = (t: number, seed: number) => Math.sin(t * 1.7 + seed) * 0.6 + Math.sin(t * 2.9 + seed * 2.3) * 0.4

function outward(s: Subject, x: number, y: number) {
  const gx = distance(s, x + 0.5, y) - distance(s, x - 0.5, y)
  const gy = distance(s, x, y + 0.5) - distance(s, x, y - 0.5)
  const len = Math.hypot(gx, gy) || 1
  point.nx = gx / len
  point.ny = gy / len
}

/** Keeps the flow from carrying smoke through the element */
function deflect(s: Subject, x: number, y: number, d: number) {
  if (d > 14) return
  outward(s, x, y)
  const into = wind.x * point.nx + wind.y * point.ny
  if (into < 0) {
    const k = into * (1 - smooth(1, 14, d))
    wind.x -= point.nx * k
    wind.y -= point.ny * k
  }
  if (d < 1) {
    wind.x += point.nx * 60
    wind.y += point.ny * 60
  }
}

/** Silk smoke: folding sheets of ink in a 3D flow, rendered by how much ink ends up on each pixel */
export function useInkSmokeOpus2(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<InkOptions> = {},
) {
  let film: Film | undefined
  let blooms: Bloom[] = []
  let ribbons: Ribbon[] = []
  let owner: Subject | undefined

  /** The drop is a small sphere of ink: rows run from its front pole to its tail */
  function land(s: Subject, b: Burst) {
    const sheet = new Sheet(54, 132, true)
    for (let r = 0; r < sheet.rows; r++) {
      const a = (r + 0.5) / sheet.rows * Math.PI
      for (let c = 0; c < sheet.cols; c++) {
        const i = r * sheet.cols + c
        // Until it is drawn, x holds the distance to the axis and y the depth along it
        sheet.born[i] = DROP * Math.sin(a)
        sheet.z[i] = DROP * Math.cos(a)
      }
    }
    const area = DROP * DROP * (Math.PI / sheet.rows) * (TAU / sheet.cols)
    return { kind: 'drop', s, sheet, area, age: 0, seed: b.seed, power: b.power, x: b.x, y: b.y, ring: DROP * 0.8, depth: 0 } satisfies Bloom
  }

  const axis = { r: new Float32Array(54 * 132), d: new Float32Array(54 * 132) }

  function openDrop(b: Bloom, dt: number, time: number) {
    const { sheet, age, seed } = b
    const size = 0.72 + 0.28 * b.power
    const goal = 54 * size
    const grow = (goal - b.ring) * 2.1
    b.ring += grow * dt
    const spin = 8600 * size * Math.exp(-age / 0.75) * smooth(0, 0.12, age)
    b.depth += (spin / (TAU * b.ring) * 1.1 + 9) * dt
    const lobes = smooth(0.12, 1.3, age)
    const fade = (1 - smooth(LIFE.drop * 0.42, LIFE.drop, age)) * smooth(0, 0.08, age) * 5.2 * (0.5 + 0.5 * b.power)
    const { cols, rows, x, y, z, ink, born } = sheet
    const core = 26 + 60 * age
    const first = age <= dt
    for (let c = 0; c < cols; c++) {
      const th = circle(c, cols)
      // Fingers: the ring runs ahead in some directions, as real drops break up
      const f = Math.sin(th * 3 + seed) * 0.5 + Math.sin(th * 5 + seed * 2.7) * 0.3 + Math.sin(th * 7 + seed * 4.1) * 0.12
      const R = b.ring * (1 + 0.28 * f * lobes)
      const Z = b.depth * (1 + (0.5 * Math.sin(th * 4 + seed * 1.9) + 0.3 * Math.sin(th * 7 + seed)) * lobes)
      const ct = Math.cos(th)
      const st = Math.sin(th)
      for (let r = 0; r < rows; r++) {
        const i = r * cols + c
        if (first) {
          axis.r[i] = born[i]!
          axis.d[i] = z[i]!
          x[i] = y[i] = 0
        }
        let q = axis.r[i]!
        let d = axis.d[i]!
        const near = q - R
        const far = q + R
        const h = d - Z
        const n = spin / TAU / (near * near + h * h + core)
        const m = spin / TAU / (far * far + h * h + core)
        const pull = 1 / (1 + (h / 26) ** 2)
        q += ((n - m) * h + grow * Math.min(1.1, q / b.ring) * pull) * dt
        d += (-n * near + m * far) * dt
        q = Math.abs(q)
        axis.r[i] = q
        axis.d[i] = d
        // Slow eddies in the water bend the whole figure out of symmetry
        const px = b.x + q * ct
        const py = b.y + q * st * 0.66 + d * 0.72
        eddies(px, py, d, time, seed, 16 * lobes, 13 * lobes)
        x[i] = x[i]! + wind.x * dt
        y[i] = y[i]! + wind.y * dt
        born[i] = q
        z[i] = 0
        ink[i] = Math.sin((r + 0.5) / rows * Math.PI) * fade
        // Positions are drawn from the figure plus the drift collected so far
        drawX[i] = px + x[i]!
        drawY[i] = py + y[i]!
      }
    }
  }

  // The drop keeps its own coordinates, so it is drawn through a second sheet
  const shown = new Sheet(54, 132, true)
  const drawX = shown.x
  const drawY = shown.y

  /** A flat sheet exactly over the element, let go point by point as the front passes */
  function cover(s: Subject, b: Burst, layer: number) {
    const step = Math.max(3.4, Math.sqrt(s.w * s.h / 3800))
    const sheet = new Sheet(Math.ceil(s.h / step) + 1, Math.ceil(s.w / step) + 1)
    const dx = s.w / (sheet.cols - 1)
    const dy = s.h / (sheet.rows - 1)
    const reach = Math.max(...[[s.x, s.y], [s.x + s.w, s.y], [s.x, s.y + s.h], [s.x + s.w, s.y + s.h]].map(([x, y]) => Math.hypot(x! - b.x, y! - b.y)))
    for (let r = 0; r < sheet.rows; r++) {
      for (let c = 0; c < sheet.cols; c++) {
        const i = r * sheet.cols + c
        sheet.x[i] = s.x + c * dx
        sheet.y[i] = s.y + r * dy
        // Points beyond a rounded corner are tucked in onto the outline
        const out = distance(s, sheet.x[i]!, sheet.y[i]!)
        if (out > 0) {
          outward(s, sheet.x[i]!, sheet.y[i]!)
          sheet.x[i] = sheet.x[i]! - point.nx * out
          sheet.y[i] = sheet.y[i]! - point.ny * out
        }
        sheet.born[i] = (Math.hypot(sheet.x[i]! - b.x, sheet.y[i]! - b.y, 24) - 24) / (reach + FRONT) * DISSOLVE
      }
    }
    return { kind: 'vanish', s, sheet, area: dx * dy, age: 0, seed: b.seed + layer * 2.2, power: b.power, x: b.x, y: b.y, ring: reach, depth: 0 } satisfies Bloom
  }

  function liftOff(b: Bloom, dt: number, time: number) {
    const { x, y, z, ink, born } = b.sheet
    const take = FRONT / (b.ring + FRONT) * DISSOLVE
    const amount = 0.24 * (0.55 + 0.45 * b.power)
    for (let i = 0; i < x.length; i++) {
      const t = b.age - born[i]!
      if (t <= 0) {
        ink[i] = 0
        continue
      }
      const free = smooth(0, 0.9, t)
      eddies(x[i]!, y[i]!, z[i]!, time, b.seed, 52 * free, 34 * free)
      x[i] = x[i]! + wind.x * dt
      y[i] = y[i]! + (wind.y - 52 * free * (0.3 + t)) * dt
      z[i] = z[i]! + wind.z * 1.5 * dt
      ink[i] = amount * Math.min(1, t / take) * (1 - smooth(0.6, 2.3, t))
    }
  }

  function ribbon(kind: Ribbon['kind'], s: Subject, from: number, power: number, seed: number): Ribbon {
    const sheet = new Sheet(kind === 'swirl' ? 190 : 64, RIBBON)
    sheet.count = 0
    return { kind, s, sheet, age: 0, seed, power, from, gap: 0, gone: false }
  }

  /** Places a row of the ribbon at its source; the row turns slowly, so the ribbon comes out twisted */
  function place(b: Ribbon, row: number, age: number, time: number, late: number) {
    const { s, sheet } = b
    let lift = 6
    let wide = 17 + 12 * s.drift
    let turn = b.seed + time * 1.1
    if (b.kind === 'swirl') {
      const speed = clamp(s.perimeter / WIND_UP * 0.85, 170, 640)
      edgeAt(s, b.from + age * speed, point)
      lift = 7 + 9 * age / WIND_UP
      wide = 24
      turn = b.seed + age * 3.4
    }
    else edgeAt(s, b.from + wobble(time * 0.16, b.seed) * Math.min(18, s.w * 0.08), point)
    const { x, y, nx, ny } = point
    const tilt = Math.cos(turn)
    const deep = Math.sin(turn)
    for (let c = 0; c < RIBBON; c++) {
      const i = row * RIBBON + c
      const q = (c / (RIBBON - 1) * 2 - 1) * wide / 2
      const side = b.kind === 'swirl' ? nx : 1
      const up = b.kind === 'swirl' ? ny : 0
      const z = q * 1.5 * deep
      sheet.z[i] = z
      // The lean is taken off again, so the ribbon leaves the outline itself
      sheet.x[i] = x + nx * lift + side * q * tilt * 0.8 - z * LEAN_X * 0.4
      sheet.y[i] = y + ny * lift + up * q * tilt * 0.8 - z * LEAN_Y * 0.4
      sheet.born[i] = b.age - late
      sheet.ink[i] = 0
      // Rows let go between two frames have already travelled a little, which keeps their spacing even
      sheet.x[i] = sheet.x[i]! + (b.kind === 'swirl' ? -ny * 100 + nx * 16 : 0) * late
      sheet.y[i] = sheet.y[i]! + (b.kind === 'swirl' ? nx * 100 + ny * 16 : -58) * late
    }
  }

  function draw(b: Ribbon, dt: number, time: number) {
    const { s, sheet } = b
    const { x, y, z, ink, born, rows } = sheet
    const winding = b.kind === 'swirl'
    const life = winding ? 1.7 : 2.6
    b.age += dt
    const feeding = winding ? b.age < WIND_UP : s.drift > 0
    const level = winding ? 1 : (0.35 + 0.65 * s.drift) * Math.min(1, s.drift * 5)

    for (let r = 0; r < sheet.count; r++) {
      const row = (sheet.first + r) % rows
      for (let c = 0; c < RIBBON; c++) {
        const i = row * RIBBON + c
        const t = b.age - born[i]!
        const free = smooth(0, winding ? 0.7 : 1.5, t)
        eddies(x[i]!, y[i]!, z[i]!, time, winding ? b.seed : 3, winding ? 34 * free : 5 + 20 * free, winding ? 32 * free : 5 + 27 * free)
        // What counts is where the point is seen, not where it is in depth
        const sx = x[i]! + z[i]! * LEAN_X
        const sy = y[i]! + z[i]! * LEAN_Y
        const d = distance(s, sx, sy)
        if (winding) {
          // The smoke keeps circling the outline for a while, slower further out, then rises off
          const round = 130 * Math.exp(-t / 0.7) * Math.exp(-Math.max(0, d) / 34)
          outward(s, sx, sy)
          wind.x += -point.ny * round + point.nx * 16
          wind.y += point.nx * round + point.ny * 16 - 52 * free
        }
        else wind.y -= 56 + 12 * s.drift
        if (!winding && d < 18) {
          // A thin cushion of air keeps the wisps from being pressed flat against the element
          outward(s, sx, sy)
          const off = 26 * (1 - smooth(3, 18, d))
          wind.x += point.nx * off
          wind.y += point.ny * off
        }
        deflect(s, sx, sy, d)
        x[i] = x[i]! + wind.x * dt
        y[i] = y[i]! + wind.y * dt
        z[i] = z[i]! + wind.z * 1.3 * dt
        const edge = c / (RIBBON - 1) * 2 - 1
        const from = winding ? smooth(0, 0.12, born[i]!) * (1 - smooth(WIND_UP * 0.75, WIND_UP, born[i]!)) : smooth(0, 0.5, born[i]!)
        ink[i] = level * from * (1 - 0.75 * edge * edge) * (winding ? 0.36 * (0.5 + 0.5 * b.power) : 0.62) * smooth(0, winding ? 0.12 : 0.28, t) * (1 - smooth(life * 0.35, life, t))
      }
    }
    while (sheet.count && b.age - born[sheet.first * RIBBON]! > life) {
      sheet.first = (sheet.first + 1) % rows
      sheet.count--
    }
    if (feeding) {
      const every = winding ? WIND_UP / 120 : life / 50
      b.gap += dt
      while (b.gap >= every) {
        b.gap -= every
        if (sheet.count === rows) {
          sheet.first = (sheet.first + 1) % rows
          sheet.count--
        }
        const row = (sheet.first + sheet.count++) % rows
        place(b, row, b.age - b.gap, time - b.gap, b.gap)
      }
    }
    else if (!sheet.count) b.gone = true
  }

  const engine: Engine = {
    dissolve: DISSOLVE,

    mask(v) {
      const reach = Math.max(Math.hypot(v.x, v.y), Math.hypot(v.w - v.x, v.y), Math.hypot(v.x, v.h - v.y), Math.hypot(v.w - v.x, v.h - v.y))
      const r = v.p * (reach + FRONT)
      return `radial-gradient(circle at ${v.x.toFixed(1)}px ${v.y.toFixed(1)}px,transparent ${(r - FRONT).toFixed(1)}px,#000 ${r.toFixed(1)}px)`
    },

    begin(s, b) {
      owner = s
      if (b.preset === 'swirl') {
        const from = nearestEdge(s, b.x, b.y)
        ribbons = ribbons.filter(r => r.kind !== 'swirl' || r.age < WIND_UP * 2)
        for (let i = 0; i < 3; i++) ribbons.push(ribbon('swirl', s, from + i * s.perimeter / 3, b.power, b.seed + i * 1.3))
      }
      else {
        // One drop at a time: a second press replaces the first
        if (b.preset === 'drop') blooms = blooms.filter(o => o.kind !== 'drop')
        if (b.preset === 'drop') blooms.push(land(s, b))
        // Two veils that part ways overlap in many more folds than one
        else blooms.push(cover(s, b, 0), cover(s, b, 1))
      }
    },

    draw(f, subjects) {
      for (const s of subjects) {
        if (s.reduced || !s.drift || ribbons.some(r => r.kind === 'wisp' && r.s === s)) continue
        const top = s.w - 2 * s.r
        const side = s.h - 2 * s.r
        const right = top + Math.PI / 2 * s.r + side * 0.85
        const left = s.perimeter / 2 + top + Math.PI / 2 * s.r + side * 0.1
        for (const [at, seed] of [[top * 0.34, 1], [top * 0.78, 2.6], [right, 4.4], [left, 5.7]] as const) {
          ribbons.push(ribbon('wisp', s, at, 1, seed + rand(0, 0.6)))
        }
      }
      if (!blooms.length && !ribbons.length) return false
      if (!film || film.w !== f.w || film.h !== f.h || film.dpr !== f.dpr) film = new Film(f.w, f.h, f.dpr)
      for (const b of blooms) {
        b.age += f.dt
        if (b.kind === 'drop') {
          openDrop(b, f.dt, f.time)
          shown.ink.set(b.sheet.ink)
          film.add(shown, b.area)
        }
        else {
          liftOff(b, f.dt, f.time)
          film.add(b.sheet, b.area)
        }
      }
      for (const b of ribbons) {
        draw(b, f.dt, f.time)
        film.add(b.sheet, b.kind === 'swirl' ? 3.7 : 2.5)
      }
      blooms = blooms.filter(b => b.age < LIFE[b.kind])
      ribbons = ribbons.filter(b => !b.gone)
      const s = owner && subjects.includes(owner) ? owner : subjects[0]
      if (s) film.show(f.ctx, s.ink, s.dark)
      return blooms.length > 0 || ribbons.length > 0
    },

    clear() {
      film = undefined
      blooms = []
      ribbons = []
      owner = undefined
    },
  }

  return useInkHost(canvas, target, options, engine)
}
