import { pull, stiffnessFor } from '../../spring'

/** Width of a tab without its label, and the space between two tabs */
export const SLOT = 44
export const GAP = 2
export const PAD = 4
/** Space around an open label: between icon and label, and after it, minus what the slot already has */
export const ROOM = 10
/** How far the lens leans towards a hovered tab, in tabs */
export const LEAN = 0.14
/** Seconds of travel that a release adds */
export const REACH = 0.14

export const MORPH = stiffnessFor(0.24)
export const QUICK = stiffnessFor(0.16)
/** The front edge of a dragged lens; the back edge follows on QUICK */
export const GRIP = stiffnessFor(0.07)

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** A value on a critically damped spring */
export class Spring {
  speed = 0
  constructor(public value: number, public goal = value) {}
  set(v: number) {
    this.value = this.goal = v
    this.speed = 0
  }

  /** True while it moves */
  step(stiffness: number, dt: number) {
    [this.value, this.speed] = pull(this.value, this.speed, this.goal, stiffness, dt)
    if (Math.abs(this.goal - this.value) < 0.0005 && Math.abs(this.speed) < 0.01) this.set(this.goal)
    return this.value !== this.goal
  }
}

/** Where position `at` (in tabs) lies between `points`; past the ends it goes on by half a tab */
function along(points: number[], widths: number[], at: number) {
  const last = points.length - 1
  if (at <= 0) return points[0]! + at * (widths[0]! + GAP) / 2
  if (at >= last) return points[last]! + (at - last) * (widths[last]! + GAP) / 2
  const i = Math.floor(at)
  return points[i]! + (points[i + 1]! - points[i]!) * (at - i)
}

/** Left and right edge of the lens in px, with `from` and `to` in tabs */
export function edges(widths: number[], from: number, to: number): [left: number, right: number] {
  let x = PAD
  const lefts = widths.map((w) => {
    const left = x
    x += w + GAP
    return left
  })
  return [along(lefts, widths, from), along(lefts.map((l, i) => l + widths[i]!), widths, to)]
}

/** Past an end the lens follows less and less, up to 0.9 */
const give = (over: number) => (0.99 * over) / (1.1 * over + 0.9)

/** The position in tabs when a lens that started on tab `from` is dragged by `dx` px */
export function dragged(widths: number[], from: number, dx: number) {
  const last = widths.length - 1
  if (!last) return Math.sign(dx) * give(Math.abs(dx) / (SLOT + GAP))
  let x = 0
  const mids = widths.map((w) => {
    const mid = x + w / 2
    x += w + GAP
    return mid
  })
  const at = mids[from]! + dx
  if (at <= mids[0]!) return -give((mids[0]! - at) / (mids[1]! - mids[0]!))
  if (at >= mids[last]!) return last + give((at - mids[last]!) / (mids[last]! - mids[last - 1]!))
  const i = mids.findIndex(m => m > at) - 1
  return i + (at - mids[i]!) / (mids[i + 1]! - mids[i]!)
}
