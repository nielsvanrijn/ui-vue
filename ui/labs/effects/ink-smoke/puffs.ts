import type { Flow, Look, Release, Stir } from './fluid'
import { clamp, rand, rgba, smooth, TAU, type Frame } from './host'

const MAX = 320
/** Ink per puff: strength times radius squared */
const MASS = 10

interface Puff { x: number, y: number, vx: number, vy: number, r: number, age: number, life: number, spin: number }

/** How much is left of a dissolving element at one place */
function left({ holes, soft }: Release, x: number, y: number, grow: number) {
  let a = 1
  for (let i = 0; i < holes.length; i += 3) a *= clamp((Math.hypot(x - holes[i]!, y - holes[i + 1]!) - grow * holes[i + 2]!) / soft + 1)
  return a
}

/** Soft puffs on the 2D canvas, for browsers without WebGL2: no real flow, but it drifts and curls the same way */
export class Puffs implements Flow {
  readonly lost = false
  private puffs: Puff[] = []
  private due = 0
  private sprite: HTMLCanvasElement | undefined
  private tint = ''

  constructor(readonly w: number, readonly h: number) {}

  private add(x: number, y: number, vx: number, vy: number, r: number, life: number) {
    if (this.puffs.length < MAX) this.puffs.push({ x, y, vx, vy, r, age: 0, life, spin: rand(-1, 1) })
  }

  splat(x: number, y: number, radius: number, vx: number, vy: number, ink: number) {
    this.due += ink * radius * radius / MASS
    const speed = Math.hypot(vx, vy)
    while (this.due > 1) {
      this.due--
      if (speed) this.add(x + rand(-2, 2), y + rand(-2, 2), vx / speed * rand(25, 70), vy / speed * rand(25, 70), radius * rand(1.6, 2.8), rand(1, 2.1))
      else {
        // A drop opens into a few arms
        const a = Math.round(rand(0, 6)) * TAU / 7 + rand(-0.3, 0.3)
        const v = rand(20, 150)
        this.add(x, y, Math.cos(a) * v, Math.sin(a) * v, radius * rand(1.2, 2.4), rand(1.2, 2.6))
      }
    }
  }

  step({ dt, time, rise, releases }: Stir) {
    for (const o of releases) {
      const [cx, cy, w, h] = o.box
      const tries = clamp(w * h / 45, 12, 170)
      for (let i = 0; i < tries; i++) {
        const x = cx + rand(-w, w)
        const y = cy + rand(-h, h)
        if (Math.random() < left(o, x, y, o.look[0]) - left(o, x, y, o.look[1])) this.add(x, y, rand(-14, 14), rand(-14, 4), rand(0.8, 1.6) * Math.min(20, h), rand(1.1, 2.3))
      }
    }
    const drag = Math.exp(-dt * 1.7)
    for (const p of this.puffs) {
      p.age += dt
      const a = Math.sin(p.x * 0.031 + time * 0.7 + p.spin) + Math.sin(p.y * 0.043 - time * 0.9)
      p.vx = p.vx * drag + Math.sin(a * 2.2) * 90 * dt
      p.vy = p.vy * drag + (Math.cos(a * 2.2) * 60 - rise * 0.32) * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.r += (9 + p.r * 0.5) * dt
    }
    this.puffs = this.puffs.filter(p => p.age < p.life)
  }

  /** One puff, lit from the top left */
  private paint({ deep, base, lit }: Look) {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 64
    const c = cv.getContext('2d')!
    const soft = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    for (let i = 0; i <= 8; i++) soft.addColorStop(i / 8, rgba(base, (1 - i / 8) ** 1.6))
    c.fillStyle = soft
    c.fillRect(0, 0, 64, 64)
    c.globalCompositeOperation = 'source-atop'
    const side = c.createLinearGradient(12, 8, 50, 56)
    side.addColorStop(0, rgba(lit, 0.75))
    side.addColorStop(0.5, rgba(base, 0))
    side.addColorStop(1, rgba(deep, 0.6))
    c.fillStyle = side
    c.fillRect(0, 0, 64, 64)
    return cv
  }

  show({ ctx, view }: Frame, look: Look, ahead: number) {
    const tint = JSON.stringify([look.deep, look.lit])
    if (!this.sprite || tint !== this.tint) this.sprite = this.paint(look)
    this.tint = tint
    const [l, t, r, b] = view
    for (const p of this.puffs) {
      const x = p.x + p.vx * ahead
      const y = p.y + p.vy * ahead
      const rim = [x - l, y - t, r - x, b - y].map((d, i) => smooth(p.r * 0.5, p.r * 0.5 + look.fades[i]!, d))
      ctx.globalAlpha = 0.17 * smooth(0, 0.12, p.age) * (1 - smooth(p.life * 0.35, p.life, p.age)) * Math.min(...rim)
      ctx.drawImage(this.sprite, x - p.r, y - p.r, p.r * 2, p.r * 2)
    }
    ctx.globalAlpha = 1
  }

  free() {
    this.puffs = []
  }
}
