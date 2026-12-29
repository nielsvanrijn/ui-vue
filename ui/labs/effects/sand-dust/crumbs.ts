import { noiseRow, rand, snapshot, type Act, type Body } from './stage'

const MAX_GRAINS = 44000
const MAX_CELLS = 18000
/** For slow devices: grains all elements share, and how far they lie apart at least and at most, in px */
const LIGHT_GRAINS = 20000
const LIGHT_GAP = [1.7, 2.3] as const
const LIGHT_CELLS = 5000
/** Steps in which the order of crumbling is sorted; far finer than a frame */
const RANKS = 2048
/** Longest time in s a grain lies loose on the surface before it goes */
export const DRY = 0.34
/** Longest time in s a grain is on its way home */
export const FLIGHT = 1.12

/** Where each value of a grain lies in its stretch of `Crumbs.grains` */
export const X = 0
export const Y = 1
export const VX = 2
export const VY = 3
export const AGE = 4
/** Moment on the clock at which it lets go, or is back home */
export const WHEN = 5
export const SEED = 6
export const LIFE = 7
export const HX = 8
export const HY = 9
/** How far it takes on the colour of sand once it is loose */
export const TINT = 10
/** No two grains of sand have quite the same colour */
export const TONE = 11
export const CELL = 12
export const STATE = 13
/** Its colour in the element, and that as loose sand */
export const OWN = 14
export const LOOSE = 15
export const SIZE = 16

/** On the element, about to let go. Settled: back in place, waiting for the rest of its cell */
export const DRYING = 0
export const FLYING = 1
export const WAITING = 2
export const HOMING = 3
export const SETTLED = 4

/** One element ground into grains, with a grid of cells that decides which part of it still stands */
export interface Crumbs {
  body: Body
  clock: number
  back: boolean
  w: number
  h: number
  cell: number
  cols: number
  rows: number
  /** Place of each cell in the order of crumbling, 0–1, and the cells in that order */
  rank: Float32Array
  order: Uint16Array
  /** How long the front takes to cross the element, and when it starts */
  sweep: number
  start: number
  solid: Uint8Array
  standing: number
  /** How far along the order cells have their grains, and are gone or whole */
  fed: number
  turned: number
  /** Moment the element last showed which cells stand */
  shown: number
  /** Only the grains that are on their way, side by side */
  grains: Float32Array
  n: number
  /** Grains a cell already has on their way when the element is called back */
  kept?: Uint8Array
  /** Grid of grains: how many, and at which column and row each cell starts */
  gx: number
  gy: number
  colAt: Uint16Array
  rowAt: Uint16Array
  pixels: ImageData
  scale: number
  /** Grains of the full version that one of these stands for */
  mass: number
  ground: [number, number, number]
  /** Offset in the noise that folds the returning sand into sheets */
  fold: number
}

const ramp = (n: number, to: (i: number) => number) => Uint16Array.from({ length: n }, (_, i) => to(i))

/** `taken` is the number of grains other elements have in the air */
export function crumble(body: Body, act: Act, gone: boolean, taken: number): Crumbs {
  const { w, h } = body
  const { light } = act
  const cell = light ? Math.max(4, Math.sqrt(w * h / LIGHT_CELLS)) : Math.max(2, Math.sqrt(w * h / MAX_CELLS))
  const cols = Math.ceil(w / cell)
  const rows = Math.ceil(h / cell)
  const count = cols * rows
  const rank = new Float32Array(count)
  const far = Math.hypot(w, h)
  const seed = Math.random() * 90
  const [big, mid, small] = [new Float32Array(cols), new Float32Array(cols), new Float32Array(cols)]
  let lo = Infinity
  let hi = -Infinity
  for (let y = 0, i = 0; y < rows; y++) {
    const py = (y + 0.5) * cell
    noiseRow(big, cols, 0.5 * cell * 0.022 + seed, cell * 0.022, py * 0.026)
    noiseRow(mid, cols, 0.5 * cell * 0.07, cell * 0.07, py * 0.07 + seed)
    noiseRow(small, cols, 0.5 * cell * 0.21 + seed, cell * 0.21, py * 0.21)
    for (let x = 0; x < cols; x++, i++) {
      const px = (x + 0.5) * cell
      const dx = px - act.x
      const dy = py - act.y
      // The press and the lee side go first; patches of noise fray the front
      const patch = big[x]! * 0.5 + mid[x]! * 0.28 + small[x]! * 0.16
      const s = 0.62 * (1 - px / w) + 0.6 * Math.sqrt(dx * dx + dy * dy) / far + 0.12 * py / h + 0.34 * patch + 0.07 * Math.random()
      rank[i] = s
      if (s < lo) lo = s
      if (s > hi) hi = s
    }
  }
  const at = new Uint32Array(RANKS + 1)
  const place = (i: number) => rank[i]! * (RANKS - 1) | 0
  for (let i = 0; i < count; i++) {
    rank[i] = (rank[i]! - lo) / (hi - lo || 1)
    at[place(i) + 1]!++
  }
  for (let i = 0; i < RANKS; i++) at[i + 1] = at[i + 1]! + at[i]!
  const order = new Uint16Array(count)
  for (let i = 0; i < count; i++) order[at[place(i)]!++] = i

  const scale = 2
  const img = snapshot(body.el, scale)
  const pixels = img.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, img.width, img.height)
  const { data } = pixels
  // The commonest colour is the element's ground; what stands out from it keeps more of its own colour
  const middle = (img.height >> 1) * img.width * 4 + 4 * Math.min(img.width - 1, Math.round(8 * scale))
  const full = Math.max(1.05, Math.sqrt(w * h / MAX_GRAINS))
  const share = Math.min(LIGHT_GAP[1], Math.sqrt(w * h / Math.max(1, LIGHT_GRAINS - taken)))
  const gap = light ? Math.max(LIGHT_GAP[0], full, share, Math.sqrt(w * h / LIGHT_GRAINS)) : full
  const gx = Math.floor(w / gap)
  const gy = Math.floor(h / gap)
  return {
    body, clock: 0, back: gone, w, h, cell, cols, rows, rank, order, sweep: 0, start: 0,
    solid: new Uint8Array(count).fill(gone ? 0 : 1), standing: gone ? 0 : count, fed: 0, turned: 0, shown: 0,
    grains: new Float32Array(gx * gy * SIZE), n: 0,
    gx, gy,
    colAt: ramp(cols + 1, i => Math.min(gx, Math.round(i * cell * gx / w))),
    rowAt: ramp(rows + 1, i => Math.min(gy, Math.round(i * cell * gy / h))),
    pixels, scale, mass: (gap / full) ** 2, ground: [data[middle]!, data[middle + 1]!, data[middle + 2]!], fold: seed,
  }
}

/** Moment on the clock at which a cell lets go, or is whole again */
export const dueOf = (c: Crumbs, cell: number) => c.start + (c.back ? 1 - c.rank[cell]! : c.rank[cell]!) * c.sweep

const clamp8 = (x: number) => x > 255 ? 255 : x < 0 ? 0 : x
export const pack = (r: number, g: number, b: number) => clamp8(r) << 16 | clamp8(g) << 8 | clamp8(b)

/** Grinds one cell of the element into grains */
export function grind(c: Crumbs, cell: number) {
  const { body: { ink }, w, h, gx, gy, colAt, rowAt, scale, grains, ground } = c
  const { data, width, height } = c.pixels
  const { page, sand } = ink
  const col = cell % c.cols
  const row = cell / c.cols | 0
  const due = dueOf(c, cell)
  let skip = c.kept ? c.kept[cell]! : 0
  for (let j = rowAt[row]!; j < rowAt[row + 1]!; j++) {
    for (let i = colAt[col]!; i < colAt[col + 1]!; i++) {
      if (skip > 0) {
        skip--
        continue
      }
      const at = c.n * SIZE
      if (at >= grains.length) return
      const x = (i + Math.random()) * w / gx
      const y = (j + Math.random()) * h / gy
      const k = (Math.min(height - 1, y * scale | 0) * width + Math.min(width - 1, x * scale | 0)) * 4
      const a = data[k + 3]! / 255
      if (a < 0.08) continue
      const r = page.r + (data[k]! - page.r) * a
      const g = page.g + (data[k + 1]! - page.g) * a
      const b = page.b + (data[k + 2]! - page.b) * a
      const apart = Math.abs(data[k]! - ground[0]) + Math.abs(data[k + 1]! - ground[1]) + Math.abs(data[k + 2]! - ground[2])
      const tint = !ink.own ? 0.96 : apart * a > 70 ? rand(0.1, 0.5) : rand(0.55, 1)
      const seed = Math.random()
      const luck = seed * 7.3 % 1
      const tone = (seed * 3.7 % 1 - 0.55) * 0.5
      const full = 1 + tone * tint
      grains[at + VX] = rand(-6, 6)
      grains[at + VY] = rand(-10, 4)
      grains[at + AGE] = 0
      grains[at + WHEN] = c.back ? due - 0.02 - 0.16 * Math.random() ** 2 : due
      grains[at + SEED] = seed
      grains[at + LIFE] = 0.45 + 2.2 * luck ** 2.6
      grains[at + HX] = x
      grains[at + HY] = y
      grains[at + TINT] = tint
      grains[at + TONE] = tone
      grains[at + CELL] = cell
      grains[at + STATE] = c.back ? WAITING : DRYING
      grains[at + OWN] = pack(r, g, b)
      grains[at + LOOSE] = pack(r + (sand.r * full - r) * tint, g + (sand.g * full - g) * tint, b + (sand.b * full - b) * tint)
      c.n++
    }
  }
}

/** Takes a grain out by moving the last one into its place */
export function drop(c: Crumbs, i: number) {
  const { grains } = c
  const last = --c.n * SIZE
  if (i * SIZE !== last) grains.copyWithin(i * SIZE, last, last + SIZE)
}

/** Goes over the element again, in the other direction: what has let go already stays where it is */
export function turn(c: Crumbs, back: boolean, start: number, sweep: number) {
  Object.assign(c, { back, start, sweep, clock: 0, fed: 0, turned: 0, shown: 0 })
  const { grains, solid } = c
  c.kept = back && c.n ? new Uint8Array(solid.length) : undefined
  for (let i = c.n - 1; i >= 0; i--) {
    const at = i * SIZE
    const state = grains[at + STATE]!
    const cell = grains[at + CELL]!
    if (back ? state === DRYING : state === WAITING) {
      drop(c, i)
    }
    else if (back) {
      grains[at + STATE] = HOMING
      grains[at + WHEN] = dueOf(c, cell) - 0.02 - 0.16 * Math.random() ** 2
      c.kept![cell]!++
    }
    else if (state !== FLYING) {
      grains[at + STATE] = FLYING
      grains[at + AGE] = 0.1
    }
  }
}

let seen = new Uint8Array(0)

/** The outline of the cells that stand, as an SVG path; what lies on the element's edge gets room for its border */
export function outline({ cols, rows, cell, solid }: Crumbs) {
  const xs = Array.from({ length: cols + 1 }, (_, i) => String(i ? i === cols ? Math.ceil(cols * cell + 5) : +(i * cell).toFixed(1) : -5))
  const ys = Array.from({ length: rows + 1 }, (_, i) => String(i ? i === rows ? Math.ceil(rows * cell + 5) : +(i * cell).toFixed(1) : -5))
  const has = (x: number, y: number) => x >= 0 && x < cols && y >= 0 && y < rows && solid[y * cols + x] === 1
  if (seen.length < solid.length) seen = new Uint8Array(solid.length)
  else seen.fill(0)
  let path = ''
  for (let i = 0; i < solid.length; i++) {
    // Every loop has a stretch along the top of a cell, and is followed once, with the cells on its right
    if (!solid[i] || seen[i] || (i >= cols && solid[i - cols])) continue
    let x = i % cols
    let y = i / cols | 0
    const left = x
    const top = y
    let dx = 1
    let dy = 0
    path += `M${xs[x]} ${ys[y]}`
    do {
      if (dx === 1) seen[y * cols + x] = 1
      x += dx
      y += dy
      const right = has(x + (dx - dy - 1) / 2, y + (dx + dy - 1) / 2)
      const ahead = right && has(x + (dx + dy - 1) / 2, y + (dy - dx - 1) / 2)
      if (right && !ahead) continue
      path += dx ? `H${xs[x]}` : `V${ys[y]}`
      const was = dx
      dx = right ? dy : -dy
      dy = right ? -was : was
    } while (x !== left || y !== top || dx !== 1)
    path += 'z'
  }
  return path
}
