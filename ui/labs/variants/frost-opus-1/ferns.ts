import { distance, edgeAt, perimeter, rand, type Ice } from './stage'

/** Floats per blade: base x, y, tip x, y, half width, birth, growing time, random, order, shard */
export const STRIDE = 10
const MAX_BLADES = 14000
const MAX_TICKS = 420

interface Tip {
  x: number
  y: number
  a: number
  /** Turn per px */
  bend: number
  order: number
  len: number
  gone: number
  id: number
  parent: number
  wait: number
  side: number
  /** Distance to the next branch */
  next: number
  /** Where and when it began, for the film of ice under it */
  from?: { x: number, y: number, tick: number }
}

/**
 * Grows frost ferns from the outline. All tips advance together over a grid in which every branch claims
 * its place, so feathers stop where they meet, as they do on a window.
 */
export function growFerns(ice: Ice): Float32Array {
  const { w, h, r, from } = ice
  // Feathers of a switch stay a little coarser than its size asks for, or they turn to noise
  const k = 0.3 + 0.7 * ice.k
  const g = { w, h, r }
  const cell = 1.05 * (0.6 + 0.4 * k)
  const pad = 30
  const cols = Math.ceil((w + pad * 2) / cell)
  const rows = Math.ceil((h + pad * 2) / cell)
  const owner = new Int32Array(cols * rows)
  const at = (x: number, y: number) => {
    const cx = ((x + w / 2 + pad) / cell) | 0
    const cy = ((y + h / 2 + pad) / cell) | 0
    return cx < 0 || cy < 0 || cx >= cols || cy >= rows ? -1 : cy * cols + cx
  }
  const rich = 0.6 + 0.4 * Math.min(1.6, ice.power)
  const reach = Math.min(w, h) * 0.5 * rich + 14 * k
  const tips: Tip[] = []
  let ids = 1
  const lag = (x: number, y: number) => from ? Math.hypot(x - from.x, y - from.y) / Math.hypot(w, h) * 46 + rand(0, 7) : rand(0, 16)
  const stem = (x: number, y: number, a: number, len: number, wait: number, bend = rand(-0.02, 0.02) / k) => tips.push({
    x, y, a, bend, order: 0, len, gone: 0, id: ids++, parent: 0, wait, side: Math.random() < 0.5 ? 1 : -1, next: rand(1, 3) * k,
  })
  const length = perimeter(g)
  for (let s = rand(0, 10); s < length; s += rand(9, 26) * k) {
    const p = edgeAt(g, s)
    // Plumes sweep in at a slant and curl back over the glass
    const lean = rand(0.15, 1.05) * (Math.random() < 0.5 ? 1 : -1)
    stem(p.x, p.y, Math.atan2(-p.ny, -p.nx) + lean, reach * (rand(0.25, 0.6) + (Math.random() < 0.34 ? rand(0.6, 1.2) : 0)), lag(p.x, p.y), -Math.sign(lean) * rand(0.004, 0.026) / k)
  }
  // Corners grow the longest plumes, one along each side
  for (const cx of [-1, 1]) {
    for (const cy of [-1, 1]) {
      const c = r * (1 - Math.SQRT1_2)
      const x = cx * (w / 2 - c)
      const y = cy * (h / 2 - c)
      const wait = lag(x, y) * 0.6
      const turn = cx * cy
      stem(x, y, Math.atan2(-cy * rand(0.35, 0.6), -cx), reach * rand(1.1, 1.7), wait, turn * rand(-0.012, 0.004) / k)
      stem(x, y, Math.atan2(-cy, -cx * rand(0.3, 0.6)), reach * rand(0.7, 1.1), wait + 4, -turn * rand(-0.012, 0.004) / k)
    }
  }

  const blades: number[] = []
  const step = 2.1 * (0.5 + 0.5 * k)
  const branches: Tip[] = []
  let last = 1
  const emit = (x0: number, y0: number, x1: number, y1: number, wide: number, tick: number, ticks: number, order: number) => {
    blades.push(x0, y0, x1, y1, wide, tick, ticks, Math.random(), order, 0)
    last = Math.max(last, tick + ticks)
  }
  const film = (t: Tip, tick: number) => {
    if (t.order && t.from && t.gone > 2 * k) emit(t.from.x, t.from.y, t.x, t.y, 1.9 * k, t.from.tick, tick - t.from.tick + 4, 3)
  }
  for (let tick = 0; tips.length && tick < MAX_TICKS && blades.length < MAX_BLADES * STRIDE; tick++) {
    let alive = 0
    for (const t of tips) {
      if (t.wait > 0) {
        t.wait--
        tips[alive++] = t
        continue
      }
      const pace = step * (t.order ? 0.72 : 1)
      t.a += (t.bend + Math.sin(t.gone * 0.21 / k + t.id) * 0.012) * pace
      const nx = t.x + Math.cos(t.a) * pace
      const ny = t.y + Math.sin(t.a) * pace
      const here = at(nx, ny)
      const ahead = at(nx + Math.cos(t.a) * cell * 1.3, ny + Math.sin(t.a) * cell * 1.3)
      if (here < 0 || ahead < 0) continue
      t.from ??= { x: t.x, y: t.y, tick }
      const taken = t.gone > pace * 1.5 && (owner[here] && owner[here] !== t.id && owner[here] !== t.parent || owner[ahead] && owner[ahead] !== t.id)
      if (taken || distance(g, nx, ny) > 1) {
        film(t, tick)
        continue
      }
      owner[here] = t.id
      const left = 1 - t.gone / t.len
      const wide = (t.order ? 0.2 + 0.36 * left : 0.45 + 0.85 * left) * (0.62 + 0.38 * k)
      emit(t.x, t.y, nx + Math.cos(t.a) * pace * 0.6, ny + Math.sin(t.a) * pace * 0.6, wide, tick, 2, t.order)
      t.x = nx
      t.y = ny
      t.gone += pace
      t.next -= pace
      while (t.next <= 0) {
        const rest = t.len - t.gone
        if (!t.order) {
          t.next += rand(1.05, 1.6) * k
          // Now and then a barb becomes a plume of its own
          const plume = rest > 16 * k && Math.random() < 0.07
          const len = plume ? rest * rand(0.45, 0.8) : Math.min(17 * k, 0.42 * rest + 2.6 * k) * rand(0.6, 1.1)
          branches.push({
            x: t.x, y: t.y, a: t.a + t.side * (plume ? rand(0.6, 0.85) : rand(0.78, 0.95)), bend: -t.side * rand(0.012, 0.03) / k,
            order: plume ? 0 : 1, len, gone: 0, id: ids++, parent: t.id, wait: 0, side: t.side, next: 1.8 * k,
          })
        }
        else {
          t.next += 1.15 * k
          const angle = t.a + t.side * 0.9
          const len = Math.min(2.6 * k, 0.4 * rest + 0.5 * k) * rand(0.6, 1.15)
          emit(t.x, t.y, t.x + Math.cos(angle) * len, t.y + Math.sin(angle) * len, 0.24 * (0.6 + 0.4 * k), tick, 3, 2)
        }
        t.side = -t.side
      }
      if (t.gone < t.len) tips[alive++] = t
      else film(t, tick)
    }
    tips.length = alive
    tips.push(...branches)
    branches.length = 0
  }
  // Hoar on the outside: short needles standing off the rim in tufts
  for (let s = 0; s < length; s += rand(0.7, 1.7) * (0.6 + 0.4 * k)) {
    const p = edgeAt(g, s)
    const tuft = 0.5 + 0.5 * Math.sin(s * 0.19 / k + Math.sin(s * 0.047 / k) * 4)
    const a = Math.atan2(p.ny, p.nx) + rand(-0.55, 0.55)
    const len = (1.6 + (2 + 7.5 * tuft) * Math.random() ** 1.6) * (0.35 + 0.65 * k) * rich
    const born = lag(p.x, p.y) + rand(0, 14)
    const x = p.x + Math.cos(a) * len
    const y = p.y + Math.sin(a) * len
    emit(p.x, p.y, x, y, rand(0.4, 0.8) * (0.6 + 0.4 * k), born, last * 0.35, 0)
    if (len < 5 * k) continue
    for (const side of [-1, 1]) emit(p.x + (x - p.x) * 0.45, p.y + (y - p.y) * 0.45, x + Math.cos(a + side * 1.9) * len * 0.3, y + Math.sin(a + side * 1.9) * len * 0.3, 0.35, born + last * 0.12, last * 0.2, 2)
  }
  const data = new Float32Array(blades)
  for (let i = 0; i < data.length; i += STRIDE) {
    data[i + 5] = data[i + 5]! / last * 0.999
    data[i + 6] = data[i + 6]! / last
  }
  return data
}
