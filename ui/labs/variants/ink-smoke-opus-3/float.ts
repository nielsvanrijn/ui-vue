import { distance, type Subject } from './host'

/** Most points on one line */
const MAX = 720
const LONG = 3.4
const SHORT = 1.1

export const swirlAt = { x: 0, y: 0 }

/** A closed line on the water, carried along by it. It gains points where it stretches and loses them where it shrinks. */
export class Line {
  x = new Float32Array(MAX)
  y = new Float32Array(MAX)
  n = 0
  private nx = new Float32Array(MAX)
  private ny = new Float32Array(MAX)

  resample() {
    const { x, y, n, nx, ny } = this
    if (n < 3) return
    // Close to the limit the line keeps only its coarser shape
    const long = n > MAX * 0.75 ? LONG * 2 : LONG
    let m = 0
    let lx = x[n - 1]!
    let ly = y[n - 1]!
    for (let i = 0; i < n; i++) {
      const px = x[i]!
      const py = y[i]!
      const d = Math.hypot(px - lx, py - ly)
      if (d < SHORT && m > 8 && n > 24) continue
      if (d > long && m < MAX - 2) {
        // The new point sits on a curve through its neighbours, so bends stay round
        const a = (i - 2 + n) % n
        const b = (i + 1) % n
        const cx = (lx + px) * 0.5625 - (x[a]! + x[b]!) * 0.0625
        const cy = (ly + py) * 0.5625 - (y[a]! + y[b]!) * 0.0625
        const ok = Math.hypot(cx - (lx + px) / 2, cy - (ly + py) / 2) < d * 0.35
        nx[m] = ok ? cx : (lx + px) / 2
        ny[m++] = ok ? cy : (ly + py) / 2
      }
      if (m >= MAX) break
      nx[m] = px
      ny[m++] = py
      lx = px
      ly = py
    }
    this.x = nx
    this.y = ny
    this.nx = x
    this.ny = y
    this.n = m
  }

  trace(ctx: CanvasRenderingContext2D | Path2D) {
    const { x, y, n } = this
    if (n < 3) return
    ctx.moveTo((x[n - 1]! + x[0]!) / 2, (y[n - 1]! + y[0]!) / 2)
    for (let i = 0; i < n; i++) {
      const j = i + 1 === n ? 0 : i + 1
      ctx.quadraticCurveTo(x[i]!, y[i]!, (x[i]! + x[j]!) / 2, (y[i]! + y[j]!) / 2)
    }
    ctx.closePath()
  }
}

/** A slow whirl in the water */
export interface Whirl { x: number, y: number, spin: number, core: number, age: number, life: number, vx: number, vy: number }

const HASH = new Float32Array(1024)
for (let i = 0; i < 1024; i++) {
  const v = Math.sin(i * 78.233 + 3.7) * 43758.5453
  HASH[i] = v - Math.floor(v)
}

/** Smooth value noise, 0–1 */
export function noise(x: number, y: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const fx = x - xi
  const fy = y - yi
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const a = HASH[(xi + yi * 61) & 1023]!
  const b = HASH[(xi + 1 + yi * 61) & 1023]!
  const c = HASH[(xi + (yi + 1) * 61) & 1023]!
  const d = HASH[(xi + 1 + (yi + 1) * 61) & 1023]!
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

function stream(x: number, y: number, t: number, stir: number, fine: number) {
  let s = (noise(x * 0.014 + 9, y * 0.014 + t * 0.16) - 0.5) * stir / 0.014
  if (fine) s += (noise(x * 0.042 - t * 0.2, y * 0.042 + 31) - 0.5) * fine / 0.042
  return s
}

/**
 * Current at a point, written to `swirlAt`. It comes from a stream function, so it neither gathers nor
 * thins the water; near an obstacle that function flattens out and the current runs along its edge.
 */
export function current(x: number, y: number, t: number, stir: number, fine: number, whirls: Whirl[], solid?: Subject) {
  const e = 1.5
  let ax = 1
  let bx = 1
  let ay = 1
  let by = 1
  if (solid) {
    const ramp = (d: number) => {
      const k = d / 26
      return k <= 0 ? 0 : k >= 1 ? 1 : k * (1.875 - k * k * (1.25 - 0.375 * k * k))
    }
    ax = ramp(distance(solid, x + e, y))
    bx = ramp(distance(solid, x - e, y))
    ay = ramp(distance(solid, x, y + e))
    by = ramp(distance(solid, x, y - e))
  }
  swirlAt.x = (stream(x, y + e, t, stir, fine) * ay - stream(x, y - e, t, stir, fine) * by) / (2 * e)
  swirlAt.y = -(stream(x + e, y, t, stir, fine) * ax - stream(x - e, y, t, stir, fine) * bx) / (2 * e)
  for (let i = 0; i < whirls.length; i++) {
    const w = whirls[i]!
    const dx = x - w.x
    const dy = y - w.y
    const d = dx * dx + dy * dy
    const k = w.spin * Math.sin(Math.PI * Math.min(1, w.age / w.life)) / (d + w.core * w.core) * Math.exp(-d / (w.core * w.core * 9))
    swirlAt.x -= dy * k
    swirlAt.y += dx * k
  }
}
