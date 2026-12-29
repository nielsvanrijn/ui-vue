import type { Bubble } from './film'
import { between, clamp, smooth, TAU, type Random } from './math'

/** Seconds the opening takes to run round a bubble */
export const tearTime = (hh: number) => clamp(0.035 + hh * 0.0006, 0.045, 0.085)

const FIELDS = 9

/** The droplets a torn film leaves behind */
export class Mist {
  /** What to draw: x, y, radius and opacity per droplet */
  readonly shown: Float32Array
  count = 0
  /** Larger droplets make up for fewer of them */
  coarse = 1
  /** x, y, vx, vy, radius, age (negative until the tear gets there), life, sinking speed, opacity */
  private data: Float32Array
  private live = 0

  constructor(private room = 1100) {
    this.data = new Float32Array(room * FIELDS)
    this.shown = new Float32Array(room * 4)
  }

  get busy() {
    return this.live > 0
  }

  /** Film gathers at the edge of the opening and breaks up there, so droplets leave along its path */
  burst(b: Bubble, rnd: Random, amount = 1) {
    const size = Math.sqrt(b.hw * b.hh)
    const n = Math.round(clamp(34 + size * 4.4, 40, 380) * amount)
    const [hx, hy, hz] = b.hole
    const time = tearTime(b.hh)
    for (let i = 0; i < n && this.live < this.room; i++) {
      // Evenly over the ball, a little denser at the rim where one looks along the film
      const z = between(rnd, -1, 1) * 0.9
      const a = rnd() * TAU
      const s = Math.sqrt(1 - z * z)
      const nx = s * Math.cos(a)
      const ny = s * Math.sin(a)
      const dot = clamp(nx * hx + ny * hy + z * hz, -1, 1)
      const angle = Math.acos(dot)
      // Away from the opening, along the film
      const k = 1 / Math.max(0.15, Math.sin(angle))
      const tx = (nx * dot - hx) * k
      const ty = (ny * dot - hy) * k
      const speed = between(rnd, 30, 150) * (0.6 + size / 90)
      const o = this.live++ * FIELDS
      const d = this.data
      const straight = Math.max(0, b.hw - b.hh)
      d[o] = b.x + nx * b.hh + (straight ? (nx * 0.35 + between(rnd, -0.65, 0.65)) * straight : 0)
      d[o + 1] = b.y + ny * b.hh
      d[o + 2] = tx * speed + nx * between(rnd, -10, 34)
      d[o + 3] = ty * speed + ny * between(rnd, -10, 34)
      const fine = rnd() ** 3
      d[o + 4] = 0.26 + fine * (0.5 + size * 0.005)
      d[o + 5] = -angle / Math.PI * time
      d[o + 6] = between(rnd, 0.35, 0.8) + fine * 0.35
      d[o + 7] = 14 + fine * 95
      d[o + 8] = between(rnd, 0.4, 1)
    }
  }

  step(h: number, wind = 0) {
    const d = this.data
    const drag = Math.exp(-h * 8.5)
    for (let i = this.live - 1; i >= 0; i--) {
      const o = i * FIELDS
      const age = d[o + 5]! += h
      if (age > d[o + 6]!) {
        this.live--
        d.copyWithin(o, this.live * FIELDS, (this.live + 1) * FIELDS)
        continue
      }
      if (age < 0) continue
      d[o + 2] = wind + (d[o + 2]! - wind) * drag
      d[o + 3] = d[o + 7]! + (d[o + 3]! - d[o + 7]!) * drag
      d[o]! += d[o + 2]! * h
      d[o + 1]! += d[o + 3]! * h
    }
  }

  /** Lays out what is visible, moved by x and y */
  show(x = 0, y = 0) {
    const d = this.data
    this.count = 0
    for (let i = 0; i < this.live; i++) {
      const o = i * FIELDS
      const age = d[o + 5]!
      if (age < 0) continue
      const q = this.count++ * 4
      const left = 1 - age / d[o + 6]!
      this.shown[q] = d[o]! + x
      this.shown[q + 1] = d[o + 1]! + y
      this.shown[q + 2] = d[o + 4]! * (0.75 + 0.25 * left) * this.coarse
      this.shown[q + 3] = d[o + 8]! * smooth(0, 0.75, left)
    }
  }

  clear() {
    this.live = this.count = 0
  }
}
