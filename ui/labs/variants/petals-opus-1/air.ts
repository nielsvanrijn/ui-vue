import { clamp, distance, rand, smooth, TAU, type Bed } from './stage'

/** x, y, z, w */
export type Quat = [number, number, number, number]
export type Vec = [number, number, number]

/** `out` = a · b, the turn b followed by a */
export function multiply(out: Quat, a: Quat, b: Quat) {
  const [ax, ay, az, aw] = a
  const [bx, by, bz, bw] = b
  out[0] = aw * bx + ax * bw + ay * bz - az * by
  out[1] = aw * by - ax * bz + ay * bw + az * bx
  out[2] = aw * bz + ax * by - ay * bx + az * bw
  out[3] = aw * bw - ax * bx - ay * by - az * bz
  return out
}

export function around(out: Quat, x: number, y: number, z: number, angle: number) {
  const s = Math.sin(angle / 2)
  out[0] = x * s
  out[1] = y * s
  out[2] = z * s
  out[3] = Math.cos(angle / 2)
  return out
}

export function rotate(out: Vec, q: Quat, x: number, y: number, z: number) {
  const [a, b, c, w] = q
  const tx = 2 * (b * z - c * y)
  const ty = 2 * (c * x - a * z)
  const tz = 2 * (a * y - b * x)
  out[0] = x + w * tx + b * tz - c * ty
  out[1] = y + w * ty + c * tx - a * tz
  out[2] = z + w * tz + a * ty - b * tx
  return out
}

/** The turn that takes the z axis to a direction */
export function facing(out: Quat, x: number, y: number, z: number) {
  const l = Math.hypot(x, y, z)
  const w = 1 + z / l
  out[0] = -y / l
  out[1] = x / l
  out[2] = 0
  out[3] = w
  return normalise(out)
}

export function normalise(q: Quat) {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1
  q[0] /= l
  q[1] /= l
  q[2] /= l
  q[3] /= l
  return q
}

/** Air that streams round the elements: the curl of a potential that is level on every outline, so it never blows through one */
export class Air {
  /** Mean wind to the right in px/s, eased towards its goal */
  speed = 0
  goal = 0
  /** Seconds the current gust still blows */
  left = 0
  /** Result of the last `sample` */
  x = 0
  y = 0
  z = 0
  private beds: Bed[] = []
  private time = 0

  gust(speed: number, seconds: number) {
    this.goal = Math.max(this.goal, speed)
    this.left = Math.max(this.left, seconds)
  }

  step(dt: number, time: number, beds: Bed[]) {
    this.beds = beds
    this.time = time
    this.left -= dt
    if (this.left <= 0) this.goal = 0
    this.speed += (this.goal - this.speed) * (1 - Math.exp(-dt * (this.goal > this.speed ? 3.2 : 0.9)))
    if (!this.goal && this.speed < 1.5) this.speed = 0
  }

  private potential(x: number, y: number, flat: number) {
    const { speed, time } = this
    const t = time * 0.9
    const eddies = Math.sin(x * 0.021 - t * 1.6 + 1.9 * Math.sin(y * 0.017 + t * 0.7)) * Math.cos(y * 0.024 + t * 0.5 + Math.sin(x * 0.013 - t))
      + 0.45 * Math.sin(x * 0.051 - t * 3.1 + 1.3 * Math.sin(y * 0.043 - t)) * Math.sin(y * 0.047 + t * 1.4)
    let level = speed * (y + 0.34 * x) + eddies * speed * 17
    for (const bed of this.beds) {
      const reach = Math.min(bed.h, bed.w) * 0.5 + 24
      const d = distance(bed, x, y)
      if (d >= reach) continue
      const open = 1 - flat * (1 - smooth(-reach * 0.5, reach, d))
      const still = speed * (bed.y + 0.34 * bed.x)
      level = still + (level - still) * open
    }
    return level
  }

  /** Air speed at a position; pieces well in front of or behind the element feel less of it */
  sample(x: number, y: number, z: number) {
    if (!this.speed) {
      this.x = this.y = this.z = 0
      return
    }
    const flat = Math.exp(-((z / 46) ** 2))
    const a = this.potential(x, y, flat)
    this.x = (this.potential(x, y + 2, flat) - a) / 2
    this.y = -(this.potential(x + 2, y, flat) - a) / 2
    this.z = this.speed * 0.42 * Math.sin(x * 0.019 + this.time * 1.7 + y * 0.011) * Math.cos(y * 0.027 - this.time * 0.8)
  }
}

/** A thin, light plate in the air */
export interface Loose {
  bed: Bed
  pos: Vec
  vel: Vec
  turn: Quat
  spin: Vec
  size: number
  /** Fall speed lying flat, px/s */
  slow: number
  /** How willingly it turns, and how much it screws while falling */
  nimble: number
  screw: number
  kind: number
  curl: number
  cup: number
  wide: number
  seed: number
  age: number
  life: number
  /** Whether it may come to rest on the top edge, and where it is guided to */
  lands: boolean
  aim: number | undefined
  /** Set once it lies down: the pose it settles in, the time it lifts off */
  rest: { x: number, y: number, z: number, pose: Quat, until: number, since: number } | undefined
  /** Brought by the breeze, not by a trigger */
  stray: boolean
}

const GRAVITY = 430
const axis: Vec = [0, 0, 0]
const along: Vec = [0, 0, 0]
const step: Quat = [0, 0, 0, 1]

/** Moves one piece on: drag is far stronger across the face than along it, which makes it glide, flutter and tumble by itself */
export function fly(p: Loose, air: Air, dt: number) {
  const parts = Math.ceil(dt / 0.009)
  const h = dt / parts
  air.sample(p.pos[0], p.pos[1], p.pos[2])
  const { x: wx, y: wy, z: wz } = air
  const across = GRAVITY / (p.slow * p.slow)
  for (let i = 0; i < parts; i++) {
    const n = rotate(axis, p.turn, 0, 0, 1)
    const rx = wx - p.vel[0]
    const ry = wy - p.vel[1]
    const rz = wz - p.vel[2]
    const speed = Math.hypot(rx, ry, rz)
    const rn = rx * n[0] + ry * n[1] + rz * n[2]
    const kn = Math.min(across * speed * h, 0.7)
    const kt = kn * 0.16
    p.vel[0] += kt * (rx - rn * n[0]) + kn * rn * n[0]
    p.vel[1] += kt * (ry - rn * n[1]) + kn * rn * n[1] + GRAVITY * h
    p.vel[2] += kt * (rz - rn * n[2]) + kn * rn * n[2]
    // The lift sits towards the leading edge and swings the face broadside, past it and back
    const swing = p.nimble * rn * h
    const long = rotate(along, p.turn, 0, 1, 0)
    const lop = p.screw * rn * speed * 0.0012 * h
    p.spin[0] += swing * (n[1] * rz - n[2] * ry) + lop * (n[0] * 0.8 + long[0] * 0.5)
    p.spin[1] += swing * (n[2] * rx - n[0] * rz) + lop * (n[1] * 0.8 + long[1] * 0.5)
    p.spin[2] += swing * (n[0] * ry - n[1] * rx) + lop * (n[2] * 0.8 + long[2] * 0.5)
    const calm = Math.exp(-h * (0.9 + speed * 0.011))
    p.spin[0] *= calm
    p.spin[1] *= calm
    p.spin[2] *= calm
    const w = Math.hypot(p.spin[0], p.spin[1], p.spin[2])
    if (w > 1e-4) normalise(multiply(p.turn, around(step, p.spin[0] / w, p.spin[1] / w, p.spin[2] / w, Math.min(w, 13) * h), p.turn))
    p.pos[0] += p.vel[0] * h
    p.pos[1] += p.vel[1] * h
    p.pos[2] += p.vel[2] * h
  }
}

/** Lets a piece touch down on the top edge; true at the moment it does */
export function touch(p: Loose) {
  const { bed, pos } = p
  if (!p.lands || p.vel[1] < 0) return false
  const top = bed.y - bed.h / 2
  const reach = bed.w / 2 - Math.max(bed.r * 0.7, p.size * 0.35)
  const x = pos[0] - bed.x
  if (Math.abs(x) > reach || Math.abs(pos[2]) > 26) return false
  return pos[1] > top - p.size * 0.22 && pos[1] < top + p.size * 0.6
}

const lean: Quat = [0, 0, 0, 1]
const fold: Quat = [0, 0, 0, 1]

/** A pose lying on the edge, hollow side up or draped over it, seen from slightly above */
export function restPose(p: Loose): Quat {
  const pose: Quat = [0, 0, 0, 1]
  const heading = rand(-0.5, 0.5) + (Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2)
  // Lying down, then tipped towards the eye so its face still shows
  around(lean, 1, 0, 0, Math.PI / 2 - rand(0.62, 1.02))
  around(fold, 0, 0, 1, heading)
  multiply(pose, lean, fold)
  multiply(pose, around(fold, 0, 0, 1, rand(-0.16, 0.16)), pose)
  // The nearer of two equal turns
  if (pose[0] * p.turn[0] + pose[1] * p.turn[1] + pose[2] * p.turn[2] + pose[3] * p.turn[3] < 0) for (let i = 0; i < 4; i++) pose[i]! *= -1
  return pose
}

export function loose(bed: Bed, pos: Vec, turn: Quat, size: number, more: Partial<Loose> = {}): Loose {
  return {
    bed, pos, turn, size, vel: [0, 0, 0], spin: [rand(-2, 2), rand(-2, 2), rand(-1, 1)], slow: rand(38, 54), nimble: rand(0.004, 0.012), screw: rand(-1, 1),
    kind: 0, curl: rand(0.35, 0.7), cup: rand(0.25, 0.5), wide: 0.52, seed: rand(0, TAU), age: 0, life: rand(5, 8), lands: false, aim: undefined, rest: undefined, stray: false, ...more,
  }
}

export const eased = (t: number) => 1 - (1 - clamp(t)) ** 3
