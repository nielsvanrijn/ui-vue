import type { Rgb } from './colour'
import { between, clamp, near, smooth, TAU, type Vec } from './math'
import { GRAVITY } from './paper'
import { ALONG, edge, type Picture } from './render'
import type { Box, Burst, View } from './stage'

const NODES = 24
const LINKS = NODES - 1
/** Seconds it stays put on the edge before it slips off */
const GRIP = 1.3

/** Where it comes down: behind the element, in front of it, or hung over its top edge */
export type Lane = 'behind' | 'front' | 'over'

/**
 * A curling paper streamer. A chain of points carries the middle line; the paper that a link has to spare
 * winds round it, so it starts as a tight roll, runs out straight while it flies and curls up again after.
 */
export interface Streamer {
  box: Box
  at: Float32Array
  was: Float32Array
  puff: Float32Array
  calm: Float32Array
  /** Paper per link in px, and how far it winds round over a link */
  link: number
  winds: Float32Array
  /** Share of the paper's length it hangs at once it has curled up */
  slacks: Float32Array
  lane: Lane
  /** How well each part of it holds the air */
  sail: Float32Array
  wide: number
  slow: number
  tint: Rgb
  phase: number
  turning: number
  eddy: number
  wait: number
  age: number
  life: number
  /** Seconds a part of it has lain on the edge */
  lain: number
}

export function streamer(b: Burst, tint: Rgb, way: number, tilt: number, reach: number, length: number, wait: number, lane: Lane): Streamer {
  const { rnd } = b
  const s: Streamer = {
    box: b.box, at: new Float32Array(NODES * 3), was: new Float32Array(NODES * 3), puff: new Float32Array(NODES * 3), calm: new Float32Array(NODES),
    link: length / LINKS, winds: new Float32Array(NODES), slacks: new Float32Array(LINKS), sail: new Float32Array(NODES), lane, wide: between(rnd, 1.9, 2.5), slow: between(rnd, 66, 84),
    tint, phase: rnd() * TAU, turning: between(rnd, 0.5, 1.2) * (rnd() < 0.5 ? -1 : 1), eddy: b.phase + rnd() * 2, wait, age: 0, life: between(rnd, 5, 6.4), lain: 0,
  }
  const hand = rnd() < 0.5 ? -1 : 1
  const radius = between(rnd, 4.6, 6)
  const [swell, dip, limp] = [rnd() * TAU, rnd() * TAU, rnd() * TAU]
  const arc = (rnd() < 0.5 ? -1 : 1) * between(rnd, 0.2, 0.5)
  const lean = near(rnd) * 0.4
  for (let i = 0; i < NODES; i++) {
    const f = i / LINKS
    // The head flies out, the tail is dragged along behind it
    const d = reach * (0.58 + 0.42 * f)
    const a = way + arc * (f - 0.4)
    const t = tilt + lean * (f - 0.5)
    const calm = 3.7 + 2.3 * f
    s.calm[i] = calm
    // Cut from the middle of a roll it is wound tighter, and it doesn't curl up evenly
    s.winds[i] = hand * s.link / (radius * (0.8 + 0.75 * f))
    if (i < LINKS) s.slacks[i] = s.link * (0.56 + 0.16 * Math.sin(f * 7 + swell))
    s.sail[i] = 1 + 0.3 * Math.sin(f * 5.2 + dip) + 0.12 * Math.sin(f * 11 + limp)
    s.puff.set([Math.cos(a) * Math.cos(t) * d * calm, Math.sin(a) * Math.cos(t) * d * calm, Math.sin(t) * d * calm], i * 3)
    s.at.set([b.at.x + Math.cos(way) * f * 3, b.at.y + Math.sin(way) * f * 3, 6 + f], i * 3)
  }
  s.was.set(s.at)
  // It already moves with the air when it leaves
  for (let i = 0; i < NODES * 3; i++) s.was[i]! -= s.puff[i]! / 120
  return s
}

/** Moves a streamer on by one step of `h` seconds */
export function unroll(s: Streamer, h: number) {
  if (s.wait > 0) {
    s.wait -= h
    return
  }
  s.age += h
  s.phase += s.turning * h
  const { at, was, puff, link, box } = s
  const t = s.age * 0.8 + s.eddy
  const drag = GRAVITY / (s.slow * s.slow)
  const top = box.y - box.h / 2
  for (let i = 0; i < NODES; i++) {
    const o = i * 3
    const a = Math.max(i - 1, 0) * 3
    const b = Math.min(i + 1, LINKS) * 3
    let tx = at[b]! - at[a]!
    let ty = at[b + 1]! - at[a + 1]!
    let tz = at[b + 2]! - at[a + 2]!
    const l = Math.hypot(tx, ty, tz) || 1
    tx /= l
    ty /= l
    tz /= l
    const fade = Math.exp(-h * s.calm[i]!)
    const [x, y, z] = [at[o]!, at[o + 1]!, at[o + 2]!]
    let vx = (x - was[o]!) / h
    let vy = (y - was[o + 1]!) / h
    let vz = (z - was[o + 2]!) / h
    const rx = (puff[o]! *= fade) + 26 * Math.sin(y * 0.017 + t + i * 0.09) + 10 * Math.sin(x * 0.03 - t * 1.7) - vx
    const ry = (puff[o + 1]! *= fade) + 9 * Math.sin(x * 0.02 + t * 1.3) - vy
    const rz = (puff[o + 2]! *= fade) + 12 * Math.sin(y * 0.017 - t * 0.9) - vz
    const speed = Math.hypot(rx, ry, rz)
    const k = Math.min(drag * s.sail[i]! * speed * h, 0.6)
    // A curled ribbon holds the air along its length nearly as well as across
    const ra = (rx * tx + ry * ty + rz * tz) * 0.45
    vx += k * (rx - ra * tx)
    vy += k * (ry - ra * ty) + GRAVITY * h
    vz += k * (rz - ra * tz)
    // Past the top edge it drifts to its side; what still hangs in front then lies over that edge
    if (y < top - 3) {
      const goal = s.lane === 'behind' ? -34 : s.lane === 'front' ? 30 : (i / LINKS - 0.45) * -44
      vz += clamp((goal - z) * 12 - vz * 5, -320, 320) * h
    }
    // Once it slips, the front pulls it off
    else if (s.lain > GRIP && z < 0) vy -= GRAVITY * 0.7 * h
    was[o] = x
    was[o + 1] = y
    was[o + 2] = z
    at[o] = x + vx * h
    at[o + 1] = y + vy * h
    at[o + 2] = z + vz * h
  }

  // Paper doesn't stretch; once the puff is spent the curl it was wound with pulls it together
  const curl = smooth(0.35, 1.5, s.age)
  for (let round = 0; round < 5; round++) {
    for (let i = 0; i < LINKS; i++) {
      const o = i * 3
      const dx = at[o + 3]! - at[o]!
      const dy = at[o + 4]! - at[o + 1]!
      const dz = at[o + 5]! - at[o + 2]!
      const d = Math.hypot(dx, dy, dz) || 1e-3
      const over = Math.max(d - link * 0.985, 0) + Math.max(Math.min(d, link) - s.slacks[i]!, 0) * curl * 0.02 - Math.max(link * 0.34 - d, 0) * curl * 0.2
      if (!over) continue
      const m = over / d / 2
      at[o]! += dx * m
      at[o + 1]! += dy * m
      at[o + 2]! += dz * m
      at[o + 3]! -= dx * m
      at[o + 4]! -= dy * m
      at[o + 5]! -= dz * m
    }
  }
  // Some stiffness, so the middle line bends in arcs
  for (let i = 1; i < LINKS; i++) {
    for (let c = 0; c < 3; c++) {
      const o = i * 3 + c
      const m = ((at[o - 3]! + at[o + 3]!) / 2 - at[o]!) * 0.05
      at[o]! += m
      at[o - 3]! -= m / 2
      at[o + 3]! -= m / 2
    }
  }

  const reach = box.w / 2 - box.r * 0.4
  const grip = s.lain < GRIP ? 0.6 : 0.04
  let lies = false
  for (let i = 0; i < NODES; i++) {
    const o = i * 3
    if (Math.abs(at[o]! - box.x) > reach || at[o + 1]! < top || at[o + 1]! > box.y + box.h / 2) continue
    const [y, z, wy, wz] = [at[o + 1]!, at[o + 2]!, was[o + 1]!, was[o + 2]!]
    if (wy <= top + 0.5 && Math.abs(z) < 7 && y > wy) {
      // Lies on the edge and grips it
      at[o + 1] = top
      at[o]! += (was[o]! - at[o]!) * grip
      at[o + 2]! += (wz - z) * grip
      lies = true
    }
    else if (wz >= 0 && z < 3) at[o + 2] = 3
    else if (wz < 0 && z > -3) at[o + 2] = -3
  }
  // A link that hangs down on both sides is held up by the edge between them
  for (let i = 0; i < LINKS; i++) {
    const o = i * 3
    const [z0, z1] = [at[o + 2]!, at[o + 5]!]
    if (z0 >= 0 === z1 >= 0) continue
    const f = z0 / (z0 - z1)
    const y = at[o + 1]! + (at[o + 4]! - at[o + 1]!) * f
    const x = at[o]! + (at[o + 3]! - at[o]!) * f
    if (y <= top || y > top + 30 || Math.abs(x - box.x) > reach) continue
    at[o + 1]! -= y - top
    at[o + 4]! -= y - top
    lies = true
  }
  if (lies) s.lain += h
}

export function gone(s: Streamer, view: View) {
  if (s.age >= s.life) return true
  for (let i = 0; i < NODES; i++) if (s.at[i * 3 + 1]! < view.b + 20) return false
  return true
}

const spot: Vec = [0, 0, 0]
const before: Vec = [0, 0, 0]
const n: Vec = [0, 0, 0]
const bi: Vec = [0, 0, 0]
const radial: Vec = [0, 0, 0]
const side: Vec = [0, 0, 0]
/** Where the points are between two steps, with the first and the last once more */
const knots = new Float32Array((NODES + 2) * 3)
const line = new Float32Array(ALONG * 3)
const winds = new Float32Array(ALONG * 3)
const outs = new Float32Array(ALONG * 3)
const loose = new Float32Array(NODES)
const turns = new Float32Array(NODES)

function cross(out: Vec, ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  out[0] = ay * bz - az * by
  out[1] = az * bx - ax * bz
  out[2] = ax * by - ay * bx
  const l = Math.hypot(out[0], out[1], out[2]) || 1
  out[0] /= l
  out[1] /= l
  out[2] /= l
}

/** Winds the paper round the middle line and writes it as a ribbon. `ahead` is the share of the next step. */
export function wound(s: Streamer, pic: Picture, ahead: number) {
  const alpha = 1 - smooth(s.life - 0.9, s.life, s.age)
  if (s.wait > 0 || alpha < 0.004) return
  const room = pic.ribbon()
  if (!room) return
  const { at, was } = s
  for (let i = 0; i < NODES + 2; i++) {
    const o = clamp(i - 1, 0, LINKS) * 3
    for (let c = 0; c < 3; c++) knots[i * 3 + c] = was[o + c]! + (at[o + c]! - was[o + c]!) * ahead
  }
  for (let i = 0; i < NODES; i++) {
    const a = (Math.min(i, LINKS - 1) + 1) * 3
    const d = Math.hypot(knots[a + 3]! - knots[a]!, knots[a + 4]! - knots[a + 1]!, knots[a + 5]! - knots[a + 2]!)
    turns[i] = i ? turns[i - 1]! + s.winds[i]! : s.phase
    loose[i] = Math.sqrt(Math.max(s.link * s.link - d * d, 0)) / Math.abs(s.winds[i]!)
  }
  for (let j = 0; j < ALONG; j++) {
    const f = j / (ALONG - 1) * LINKS
    const i = Math.min(Math.floor(f), LINKS - 1)
    const u = f - i
    for (let c = 0; c < 3; c++) {
      const o = i * 3 + c
      const p0 = knots[o]!
      const p1 = knots[o + 3]!
      const p2 = knots[o + 6]!
      const p3 = knots[o + 9]!
      line[j * 3 + c] = p1 + 0.5 * u * (p2 - p0 + u * (2 * p0 - 5 * p1 + 4 * p2 - p3 + u * (3 * (p1 - p2) + p3 - p0)))
    }
  }
  n[0] = 0
  n[1] = 0
  n[2] = 1
  for (let j = 0; j < ALONG; j++) {
    const a = Math.max(j - 1, 0) * 3
    const b = Math.min(j + 1, ALONG - 1) * 3
    let tx = line[b]! - line[a]!
    let ty = line[b + 1]! - line[a + 1]!
    let tz = line[b + 2]! - line[a + 2]!
    const l = Math.hypot(tx, ty, tz) || 1
    tx /= l
    ty /= l
    tz /= l
    // Carries the frame along without twisting it
    cross(bi, tx, ty, tz, n[0], n[1], n[2])
    cross(n, bi[0], bi[1], bi[2], tx, ty, tz)
    const f = j / (ALONG - 1) * LINKS
    const i = Math.min(Math.floor(f), LINKS - 1)
    const r = loose[i]! + (loose[i + 1]! - loose[i]!) * (f - i)
    const w = turns[i]! + (turns[i + 1]! - turns[i]!) * (f - i)
    const cw = Math.cos(w)
    const sw = Math.sin(w)
    for (let c = 0; c < 3; c++) {
      const out = n[c]! * cw + bi[c]! * sw
      outs[j * 3 + c] = out
      winds[j * 3 + c] = line[j * 3 + c]! + out * r
    }
  }
  for (let j = 0; j < ALONG; j++) {
    const a = Math.max(j - 1, 0) * 3
    const b = Math.min(j + 1, ALONG - 1) * 3
    for (let c = 0; c < 3; c++) {
      spot[c] = winds[j * 3 + c]!
      before[c] = winds[b + c]! - winds[a + c]!
      radial[c] = outs[j * 3 + c]!
    }
    cross(side, before[0], before[1], before[2], radial[0], radial[1], radial[2])
    cross(radial, side[0], side[1], side[2], before[0], before[1], before[2])
    for (let c = 0; c < 3; c++) side[c]! *= s.wide
    // A curl in front of the element doesn't sink into it
    if (line[j * 3 + 2]! >= 0) spot[2] = Math.max(spot[2], Math.abs(side[2]) + 0.4)
    edge(room.data, room.at + j * 24, spot, side, radial, s.tint, alpha)
  }
}
