import { distance, smooth, type Bed } from './stage'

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
