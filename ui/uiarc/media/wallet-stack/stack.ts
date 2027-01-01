import { pull, stiffnessFor } from '../../spring'

export const MOVE = stiffnessFor(0.24)
export const TURN = stiffnessFor(0.4)

/** Height of a card as a part of its width, as on a real one */
export const RATIO = 53.98 / 85.6
/** Room below a card for its activity */
export const BELOW = 208
/** Size of a card that lies open */
export const OPEN = 0.88
/** How deep the stack and the pocket still show their cards */
const DEPTH = 4

export const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Pulls back harder the further it goes, and never passes 1 */
export const rubber = (v: number) => 1 - 1 / (v * 0.55 + 1)

export class Spring {
  speed = 0
  constructor(public value: number, public goal = value) {}
  set(v: number) {
    this.value = this.goal = v
    this.speed = 0
  }

  /** Returns whether it is still moving */
  step(stiffness: number, dt: number) {
    [this.value, this.speed] = pull(this.value, this.speed, this.goal, stiffness, dt)
    if (Math.abs(this.goal - this.value) < 0.0005 && Math.abs(this.speed) < 0.01) this.set(this.goal)
    return this.value !== this.goal
  }
}

export interface Pose { y: number, scale: number, shadow: number }
export interface Stack {
  /** Width of a card in px */
  width: number
  count: number
  /** Card in front; in between while it moves */
  front: number
  /** 0 is the closed stack, 1 a card that lies open */
  open: number
  /** 0 is closed up, 1 fanned out */
  fan: number
}

const blend = (a: Pose, b: Pose, t: number): Pose => ({ y: mix(a.y, b.y, t), scale: mix(a.scale, b.scale, t), shadow: mix(a.shadow, b.shadow, t) })

/** Where the front card lies and where the pocket starts, in px */
export function levels({ width, count, fan }: Stack) {
  const h = width * RATIO
  const middle = (h + BELOW) / 2 - 21 - (h - Math.min(count - 1, DEPTH) * 0.06 * h) / 2
  return { front: middle + fan * 0.24 * h, pocket: h + BELOW - 30 }
}

function closed(i: number, stack: Stack): Pose {
  const { front, pocket } = levels(stack)
  const d = i - stack.front
  if (d <= -1) {
    const deep = Math.min(-d - 1, DEPTH)
    return { y: pocket + 7 * deep, scale: 0.9 + 0.02 * deep, shadow: 0 }
  }
  if (d < 0) return blend({ y: front, scale: 1, shadow: 0.45 }, { y: pocket, scale: 0.9, shadow: 0 }, -d)
  const deep = Math.min(d, DEPTH)
  return { y: front - deep * (0.06 + 0.16 * stack.fan) * stack.width * RATIO, scale: 1 - 0.05 * deep, shadow: 0.15 + 0.3 * Math.max(0, 1 - d) }
}

function opened(i: number, front: number, stack: Stack): Pose {
  if (i === front) return { y: 0, scale: OPEN, shadow: 1 }
  const deep = clamp(stack.count - 2 - (i < front ? i : i - 1), 0, DEPTH)
  return { y: levels(stack).pocket + 6 * deep, scale: 0.9 + 0.02 * deep, shadow: 0 }
}

export function place(i: number, stack: Stack): Pose {
  const shut = closed(i, stack)
  if (!stack.open) return shut
  const front = clamp(stack.front, 0, stack.count - 1)
  const low = Math.floor(front)
  return blend(shut, blend(opened(i, low, stack), opened(i, Math.ceil(front), stack), front - low), stack.open)
}
