/** Where the ball lies at either end. One way is exactly one turn of the ball, so the same half is always on top */
export const END = Math.PI / 2
export const BALL = 0.5
/** Where the blocks meet, on either side of the middle, and how far they rise */
export const CUT = 0.74
export const LIFT = 1.68
/** Seconds from one side to the other */
export const DURATION = 2.05

export interface Pose { ball: number, left: number, middle: number, right: number }
interface Spring { at: number, speed: number }
export type Springs = Record<keyof Pose, Spring>
/** 1 is to the right (on), -1 to the left (off) */
export type Way = 1 | -1

/** Time in s and value, for a trip from one side to the other */
type Keys = [number, number][]
const BALL_KEYS: Keys = [[0.35, 0], [0.62, 0.1], [0.82, 0.27], [1.04, 0.52], [1.26, 0.75], [1.54, 0.93], [1.9, 1]]
// Blocks wait at the height of the ball, so it rolls over level wood all the way
const FROM: Keys = [[0.92, 1], [1.55, 0]]
const MIDDLE: Keys = [[0, 0], [0.56, 1], [1.42, 1], [2.05, 0]]
const TO: Keys = [[0.45, 0], [1.05, 1]]

/** Smooth through the keys, without running past them */
function read(keys: Keys, t: number) {
  const slope = (i: number) => (keys[i + 1]![1] - keys[i]![1]) / (keys[i + 1]![0] - keys[i]![0])
  const tangent = (i: number) => {
    if (i === 0 || i === keys.length - 1) return 0
    const a = slope(i - 1), b = slope(i)
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  }
  if (t <= keys[0]![0]) return keys[0]![1]
  const last = keys.length - 1
  if (t >= keys[last]![0]) return keys[last]![1]
  const i = keys.findIndex(k => k[0] > t) - 1
  const [t0, a] = keys[i]!, [t1, b] = keys[i + 1]!
  const w = t1 - t0
  const u = (t - t0) / w
  const v = 1 - u
  return v * v * (1 + 2 * u) * a + u * v * v * w * tangent(i) + u * u * (3 - 2 * u) * b - u * u * v * w * tangent(i + 1)
}

/** The pose at `p` from 0 to 1 on the way to the left or the right */
export function poseAt(p: number, way: Way): Pose {
  const t = p * DURATION
  const ball = way * END * (2 * read(BALL_KEYS, t) - 1)
  const from = read(FROM, t), to = read(TO, t)
  return { ball, middle: read(MIDDLE, t), left: way > 0 ? from : to, right: way > 0 ? to : from }
}

/** Where on the way back the ball is in the same place, for a change of mind halfway */
export function turnBack(p: number) {
  const goal = 1 - read(BALL_KEYS, p * DURATION)
  let low = 0, high = 1
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2
    if (read(BALL_KEYS, mid * DURATION) < goal) low = mid
    else high = mid
  }
  return low
}

export function springsAt(pose: Pose): Springs {
  const still = (at: number) => ({ at, speed: 0 })
  return { ball: still(pose.ball), left: still(pose.left), middle: still(pose.middle), right: still(pose.right) }
}

/** How far the ball can go without running into a step between two blocks */
function room(s: Springs): [number, number] {
  let low = -Infinity, high = Infinity
  for (const [seam, a, b] of [[-CUT, s.left.at, s.middle.at], [CUT, s.middle.at, s.right.at]] as const) {
    const step = Math.min(LIFT * Math.abs(a - b), BALL)
    if (step < 0.004) continue
    const gap = Math.sqrt(step * (2 * BALL - step))
    if (s.ball.at < seam) high = Math.min(high, seam - gap)
    else low = Math.max(low, seam + gap)
  }
  return [low, high]
}

/** Lets everything follow the pose with some give. Returns whether anything still moves. `dt` in s */
export function follow(springs: Springs, goal: Pose, dt: number) {
  let moving = false
  const { ball } = springs
  if (Math.abs(goal.ball - ball.at) > 0.4) {
    // The ball is held up: the blocks still ahead of it stay or come up
    const from = Math.min(goal.ball, ball.at) - 0.1, to = Math.max(goal.ball, ball.at) + 0.1
    goal = {
      ball: goal.ball,
      left: from < -CUT ? 1 : goal.left,
      middle: from < CUT && to > -CUT ? 1 : goal.middle,
      right: to > CUT ? 1 : goal.right,
    }
  }
  for (const key of ['left', 'middle', 'right', 'ball'] as const) {
    const s = springs[key]
    // The ball rocks a little in its bowl, the heavy blocks stop dead
    const [pull, drag] = key === 'ball' ? [260, 20] : [600, 49]
    const [low, high] = key === 'ball' ? room(springs) : [0, 1]
    for (let left = dt; left > 0; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240)
      s.speed += ((goal[key] - s.at) * pull - s.speed * drag) * h
      s.at += s.speed * h
      if (s.at < low || s.at > high) {
        s.at = Math.min(high, Math.max(low, s.at))
        s.speed = 0
      }
    }
    if (Math.abs(goal[key] - s.at) > 0.0008 || Math.abs(s.speed) > 0.006) moving = true
  }
  return moving
}
