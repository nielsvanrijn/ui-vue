import type { Pose } from './engine'

/** Radius of the head's front in body units: what a turn moves on screen */
const FRONT = 34
/** Movement that shows, in device pixels; less than this waits for the next frame */
const LEAST = 0.2
/** Up to this many CSS pixels a second, 30 pictures a second are as smooth as 60 */
const SLOW = 15
/** Pictures still drawn once a pose stands quite still, so that light and halo ease out */
const SETTLE = 60
/** Between two light updates at most this much turn, in radians */
const LIT = 0.07

export interface Rate {
  /** Pictures a second at most */
  fps: number
  /** Shortest time between two light updates, in ms */
  light: number
}
export const FULL: Rate = { fps: 60, light: 40 }
export const LIGHTER: Rate = { fps: 24, light: 120 }

/** How far two poses lie apart, in body units (the body is 100 tall) */
function apart(a: Pose, b: Pose) {
  const d = (k: 'x' | 'y' | 'sx' | 'sy' | 'yaw' | 'pitch' | 'roll' | 'blinkL' | 'blinkR' | 'laugh' | 'breath' | 'lookX' | 'lookY' | 'whirl' | 'whirlAngle') => Math.abs(a[k] - b[k])
  return Math.hypot(d('x'), d('y'))
    + 50 * d('sx') + 100 * d('sy')
    + FRONT * (d('yaw') + d('pitch')) + 50 * d('roll')
    + 12 * (Math.max(d('blinkL'), d('blinkR')) + d('laugh')) + d('breath')
    + Math.max(d('lookX'), d('lookY'))
    + (a.whirl || b.whirl ? 57 * (d('whirl') + d('whirlAngle')) : 0)
    + 15 * Math.max(...a.w.map((w, i) => Math.abs(w - b.w[i]!)))
}

const copy = (p: Pose): Pose => ({ ...p, w: [...p.w] })

/** Decides per avatar which frames are worth drawing, and which of those need new light */
export function createPace() {
  let drawn: Pose | undefined
  let lit: Pose | undefined
  let since = 0
  let dark = 0
  let rest = 0
  let calm = 0

  return {
    /** Whether it has moved fast enough to need every frame in the last second */
    get quick() {
      return calm < 1000
    },
    /** True when the pose has moved enough since the last drawn one. `dt` in ms */
    due(pose: Pose, dt: number, px: number, dpr: number, rate = FULL) {
      since += dt
      calm += dt
      if (!drawn) return true
      const moved = apart(pose, drawn) * px / 100
      rest = moved ? 0 : rest + 1
      if (rest ? rest > SETTLE : moved * dpr < LEAST) return false
      const slow = moved / since * 1000 < SLOW
      if (!slow) calm = 0
      return since > 1000 / (slow ? Math.min(30, rate.fps) : rate.fps) - 6
    },
    /** Marks this pose as drawn; false when the light of the last picture still does */
    draw(pose: Pose, rate = FULL) {
      dark += since
      since = 0
      drawn = copy(pose)
      const turn = lit ? Math.max(Math.abs(pose.yaw - lit.yaw), Math.abs(pose.pitch - lit.pitch), Math.abs(pose.roll - lit.roll)) : Infinity
      if (dark < rate.light && turn < LIT * rate.light / FULL.light) return false
      dark = 0
      lit = drawn
      return true
    },
    /** Draw the next frame whatever it shows: the look itself has changed */
    reset() {
      drawn = lit = undefined
    },
  }
}
