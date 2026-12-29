import type { Rgb } from './colour'
import type { Picture } from './render'
import type { Box, Burst, View } from './stage'
import { anyTurn, around, between, clamp, multiply, normalise, rotate, smooth, TAU, type Quat, type Random, type Vec } from './math'

export const GRAVITY = 520
const MOST = 340

/** One thin sheet of paper in the air. Positions are in px from the wrapper's top left, z towards the eye. */
export interface Sheet {
  box: Box
  rnd: Random
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  turn: Quat
  spin: Vec
  /** Half the width and half the length */
  wide: number
  long: number
  disc: boolean
  /** Falling speed lying flat, px/s */
  slow: number
  /** Autorotation about its long axis: direction and willingness, 0 for one that see-saws */
  roll: number
  nimble: number
  /** Curve it was cut with, in radians over its length, its direction, and the curve with the load of the air */
  curl: number
  skew: number
  bend: number
  tint: Rgb
  /** 0 matt paper – 1 metal foil; -1 is tissue that lets light through */
  foil: number
  seed: number
  /** The puff of air that carries it: velocity, and how fast that dies down */
  puff: Vec
  calm: number
  /** Phase of the slow eddies, shared by a burst, and their strength */
  eddy: number
  stir: number
  /** Seconds before it leaves, seconds in the air, and when it is gone */
  wait: number
  age: number
  life: number
  /** Seconds it takes to appear */
  enter: number
  /** May come down on the top edge */
  lands: boolean
  /** Where on that edge it is guided to */
  aim: number | undefined
  /** Depth it drifts to once it is above the element, so it comes down behind or in front of it */
  lane: number | undefined
  rest: { x: number, y: number, z: number, pose: Quat, for: number, stay: number, slides: boolean } | undefined
  still: boolean
}

export function sheet(b: Burst, tint: Rgb, more: Partial<Sheet> = {}): Sheet {
  const { rnd } = b
  const kind = rnd()
  return {
    box: b.box, rnd, x: b.at.x, y: b.at.y, z: 6, vx: 0, vy: 0, vz: 0,
    turn: anyTurn(rnd), spin: [between(rnd, -5, 5), between(rnd, -5, 5), between(rnd, -3, 3)],
    wide: 3, long: 5.5, disc: false, slow: between(rnd, 52, 78),
    roll: kind < 0.62 ? (rnd() < 0.5 ? -1 : 1) * between(rnd, 0.65, 1.1) : 0, nimble: between(rnd, 0.006, 0.014),
    curl: between(rnd, 0.35, 1.05) * (rnd() < 0.5 ? -1 : 1), skew: between(rnd, -0.5, 0.5), bend: 0, tint, foil: 0, seed: rnd() * TAU,
    puff: [0, 0, 0], calm: 6, eddy: b.phase, stir: 16, wait: 0, age: 0, life: 6, enter: 0, lands: false, aim: undefined, lane: undefined, rest: undefined, still: false,
    ...more,
  }
}

const normal: Vec = [0, 0, 0]
const axis: Vec = [0, 0, 0]
const step: Quat = [0, 0, 0, 1]
const part: Quat = [0, 0, 0, 1]

/** The pose of a sheet lying on the edge, tipped enough towards the eye to show its face */
function lying(rnd: Random, like: Quat): Quat {
  const pose: Quat = [0, 0, 0, 1]
  multiply(pose, around(step, 1, 0, 0, Math.PI / 2 - between(rnd, 0.5, 0.95)), around(part, 0, 0, 1, rnd() * TAU))
  multiply(pose, around(step, 0, 0, 1, between(rnd, -0.2, 0.2)), pose)
  if (pose[0] * like[0] + pose[1] * like[1] + pose[2] * like[2] + pose[3] * like[3] < 0) for (let i = 0; i < 4; i++) pose[i]! *= -1
  return pose
}

/**
 * A quasi-steady thin plate: drag is far stronger across the face than along it, the lift swings the face
 * broadside, and a plate that rolls about its long axis is carried sideways by its own spin.
 */
function fly(s: Sheet, h: number) {
  const fade = Math.exp(-h * s.calm)
  const { puff, vx, vy, vz } = s
  puff[0] *= fade
  puff[1] *= fade
  puff[2] *= fade
  const t = s.age * 0.8 + s.eddy
  const rx = puff[0] + s.stir * (Math.sin(s.y * 0.013 + t) + 0.6 * Math.sin(s.x * 0.019 - t * 1.4)) - vx
  const ry = puff[1] + s.stir * 0.5 * Math.sin(s.x * 0.016 + t * 1.2) - vy
  const rz = puff[2] + s.stir * 0.5 * Math.sin(s.x * 0.011 - t + s.y * 0.009) - vz
  const speed = Math.hypot(rx, ry, rz)
  const n = rotate(normal, s.turn, 0, 0, 1)
  const a = rotate(axis, s.turn, 0, 1, 0)
  const rn = rx * n[0] + ry * n[1] + rz * n[2]
  const kn = Math.min(GRAVITY / (s.slow * s.slow) * speed * h, 0.6)
  const kt = kn * 0.15
  const roll = s.spin[0] * a[0] + s.spin[1] * a[1] + s.spin[2] * a[2]
  const lift = 0.2 * clamp(roll, -14, 14) * h * Math.min(1, 160 / (speed + 1))
  s.vx += kt * (rx - rn * n[0]) + kn * rn * n[0] + lift * (a[1] * rz - a[2] * ry)
  s.vy += kt * (ry - rn * n[1]) + kn * rn * n[1] + lift * (a[2] * rx - a[0] * rz) + GRAVITY * h
  s.vz += kt * (rz - rn * n[2]) + kn * rn * n[2] + lift * (a[0] * ry - a[1] * rx)

  const swing = s.nimble * clamp(rn, -220, 220) * h * (s.roll ? 0.25 : 1)
  s.spin[0] += swing * (n[1] * rz - n[2] * ry)
  s.spin[1] += swing * (n[2] * rx - n[0] * rz)
  s.spin[2] += swing * (n[0] * ry - n[1] * rx)
  const damp = Math.exp(-h * (0.9 + Math.min(speed, 500) * 0.012))
  s.spin[0] *= damp
  s.spin[1] *= damp
  s.spin[2] *= damp
  if (s.roll) {
    // Autorotation settles at a speed set by the air that crosses the long axis; the axis itself levels out
    const ra = rx * a[0] + ry * a[1] + rz * a[2]
    const cross = Math.sqrt(Math.max(speed * speed - ra * ra, 0))
    const goal = s.roll * Math.min(cross * 0.34 / s.wide, 15)
    const gain = (goal - roll * damp) * (1 - Math.exp(-h * 7))
    const level = -a[1] * 9 * h
    s.spin[0] += a[0] * gain - a[2] * level
    s.spin[1] += a[1] * gain
    s.spin[2] += a[2] * gain + a[0] * level
  }
  const w = Math.hypot(s.spin[0], s.spin[1], s.spin[2])
  if (w > 1e-4) normalise(multiply(s.turn, around(step, s.spin[0] / w, s.spin[1] / w, s.spin[2] / w, Math.min(w, 17) * h), s.turn))
  s.bend += (s.curl + clamp(rn * 0.004, -0.7, 0.7) - s.bend) * (1 - Math.exp(-h * 12))
}

/** All sheets of one instance */
export class Flock {
  sheets: Sheet[] = []

  add(s: Sheet) {
    if (this.sheets.length < MOST) this.sheets.push(s)
  }

  /** Rows of sheets already on the edge; more land on top of them */
  private heap(box: Box, x: number) {
    let n = 0
    for (const s of this.sheets) if (s.rest && s.box === box && Math.abs(s.rest.x - x) < 7) n++
    return Math.min(n, 4) * 1.5
  }

  private settle(s: Sheet, x: number) {
    const { rnd } = s
    s.rest = {
      x, y: -0.8 - this.heap(s.box, x), z: between(rnd, 1.5, 4), pose: lying(rnd, s.turn),
      for: 0, stay: between(rnd, 1.1, 2.8), slides: rnd() < 0.55,
    }
    s.vx = s.vy = s.vz = 0
  }

  private rest(s: Sheet, h: number) {
    const r = s.rest!
    r.for += h
    const ease = 1 - Math.exp(-h * 11)
    const rock = Math.exp(-r.for * 5) * Math.sin(r.for * 15) * 0.22
    multiply(step, around(part, 0, 0, 1, rock), r.pose)
    for (let i = 0; i < 4; i++) s.turn[i]! += (step[i]! - s.turn[i]!) * ease
    normalise(s.turn)
    // Creeps forward before it tips over the edge
    const slip = r.slides ? smooth(r.stay - 0.5, r.stay, r.for) : 0
    s.x += (s.box.x + r.x - s.x) * ease
    s.y += (s.box.y - s.box.h / 2 + r.y - s.y) * ease
    s.z += (r.z + slip * 5 - s.z) * ease
    s.bend += (s.curl * 0.6 - s.bend) * ease
    if (r.for < r.stay) return
    if (r.slides) {
      s.rest = undefined
      s.lands = false
      s.vz = between(s.rnd, 24, 40)
      s.vy = 10
      s.spin = [between(s.rnd, -5, -2.5), between(s.rnd, -1, 1), between(s.rnd, -1, 1)]
      s.life = Math.max(s.life, s.age + 1.8)
    }
    else s.life = Math.min(s.life, s.age + 0.7)
  }

  step(h: number) {
    for (const s of this.sheets) {
      if (s.wait > 0) {
        s.wait -= h
        continue
      }
      s.age += h
      if (s.still) continue
      if (s.rest) {
        this.rest(s, h)
        continue
      }
      const { box } = s
      const top = box.y - box.h / 2
      if (s.lands && s.vy > 0 && s.y < top) {
        // Brings a sheet that is bound for the edge into its plane
        s.vz += clamp((3 - s.z) * 10 - s.vz * 4, -240, 240) * h
        if (s.aim !== undefined) s.vx += clamp((box.x + s.aim - s.x) * 5 - s.vx * 2.4, -170, 170) * h
      }
      else if (s.lane !== undefined && s.y < top - 4) s.vz += clamp((s.lane - s.z) * 7 - s.vz * 4, -260, 260) * h
      fly(s, h)
      const wasIn = Math.abs(s.x - box.x) < box.w / 2 && s.y > top && s.y < box.y + box.h / 2
      const front = s.z >= 0
      s.x += s.vx * h
      s.y += s.vy * h
      s.z += s.vz * h
      const reach = box.w / 2 - Math.max(box.r * 0.6, 3)
      if (s.lands && s.vy > 0 && Math.abs(s.x - box.x) < reach && Math.abs(s.z) < 22 && s.y > top - 2 && s.y < top + 5) this.settle(s, s.x - box.x)
      // The element is solid: what is in front of it stays in front
      if (wasIn && front && s.z < 2) {
        s.z = 2
        s.vz = Math.max(s.vz, 0)
      }
    }
  }

  /** Removes what is done; true while something is left */
  sweep(view: View, deep: number) {
    this.sheets = this.sheets.filter((s) => {
      const k = 1 / (1 - clamp(s.z / deep, -2, 0.7))
      const x = s.box.x + (s.x - s.box.x) * k
      const y = s.box.y + (s.y - s.box.y) * k
      return s.age < s.life && y < view.b + 24 && x > view.l - 160 && x < view.r + 160 && s.z < deep * 0.62
    })
    return this.sheets.length > 0
  }

  draw(p: Picture, ahead: number, deep: number) {
    for (const s of this.sheets) {
      if (s.wait > 0) continue
      const go = s.rest || s.still ? 0 : ahead
      const alpha = (s.enter ? smooth(0, s.enter, s.age) : 1) * (1 - smooth(s.life - 0.7, s.life, s.age)) * (1 - smooth(deep * 0.45, deep * 0.6, s.z))
      if (alpha > 0.003) p.sheet(s, s.x + s.vx * go, s.y + s.vy * go, s.z + s.vz * go, alpha)
    }
  }

  /** Reduced motion: a few sheets already lie on the edge and only fade */
  pose(b: Burst, count: number, make: (tint: Rgb) => Partial<Sheet>) {
    const { box, rnd } = b
    const reach = box.w / 2 - Math.max(box.r * 0.6, 5)
    for (let i = 0; i < count; i++) {
      const s = sheet(b, b.tints[i % b.tints.length]!, make(b.tints[i % b.tints.length]!))
      const x = (i + 0.5 + between(rnd, -0.4, 0.4)) / count * 2 * reach - reach
      Object.assign(s, { x: box.x + x, y: box.y - box.h / 2 - 1, z: 3, turn: lying(rnd, s.turn), bend: s.curl * 0.6, still: true, wait: 0, enter: 0.6, life: 3.6 })
      this.add(s)
    }
  }
}
