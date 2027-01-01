export type Range = [start: number, end: number]
export interface Tick { value: number, label: string }

/** A spring whose damping is free, so that it may overshoot a hair */
export interface Feel { stiffness: number, damping: number }
/** Presets, keys, a coasting window and new data */
export const GLIDE: Feel = { stiffness: 300, damping: 32 }
/** Letting go of an edge, and catching up with a finger that pressed outside the window */
export const SNAP: Feel = { stiffness: 700, damping: 48 }
/** Grips that stretch and the tint of a held window */
export const LIFT: Feel = { stiffness: 900, damping: 48 }

export interface Moving { at: number, speed: number, goal: number }
export const resting = (at: number): Moving => ({ at, speed: 0, goal: at })

/** Moves a value `ms` towards its goal. Returns false once it lies still, less than `near` away */
export function step(m: Moving, { stiffness, damping }: Feel, ms: number, near: number) {
  for (let left = ms / 1000; left > 0; left -= 1 / 240) {
    const h = Math.min(left, 1 / 240)
    m.speed += ((m.goal - m.at) * stiffness - m.speed * damping) * h
    m.at += m.speed * h
  }
  if (Math.abs(m.goal - m.at) > near || Math.abs(m.speed) > near * 20) return true
  m.at = m.goal
  m.speed = 0
  return false
}

export const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))
/** How far something gives that is pulled `by` px past its limit; never more than `most` */
export const rubber = (by: number, most: number) => Math.sign(by) * most * (1 - 1 / ((Math.abs(by) * 0.55) / most + 1))

/** Heights from the top of a chart of 100, with a little air above the highest point */
export function heightsOf(data: readonly number[]) {
  const low = Math.min(0, ...data)
  const span = (Math.max(0, ...data) - low) * 1.12 || 1
  return data.map(v => 100 - ((v - low) / span) * 100)
}
/** The same shape with another number of points, so that it can change into it */
export function resample(heights: readonly number[], count: number) {
  if (heights.length === count) return [...heights]
  const last = heights.length - 1
  return Array.from({ length: count }, (_, i) => {
    const at = count > 1 ? (i / (count - 1)) * last : last
    const a = heights[Math.floor(at)] ?? 100
    return a + ((heights[Math.ceil(at)] ?? a) - a) * (at % 1)
  })
}

/** A curve through the points that never swings past them, in a box of 1000 by 100 */
export function pathsOf(heights: readonly number[]) {
  const last = heights.length - 1
  if (last < 1) return { line: '', area: '' }
  const gap = 1000 / last
  const rise = (i: number) => (heights[i + 1]! - heights[i]!) / gap
  const slopes = heights.map((_, i) => {
    if (!i || i === last) return 0
    const a = rise(i - 1)
    const b = rise(i)
    return a * b <= 0 ? 0 : Math.sign(a) * Math.min(2 * Math.abs(a), 2 * Math.abs(b), Math.abs(a + b) / 2)
  })
  slopes[0] = last > 1 ? (3 * rise(0) - slopes[1]!) / 2 : rise(0)
  slopes[last] = last > 1 ? (3 * rise(last - 1) - slopes[last - 1]!) / 2 : rise(0)
  const n = (v: number) => v.toFixed(2)
  let line = `M0,${n(heights[0]!)}`
  for (let i = 1; i <= last; i++) {
    const from = (i - 1) * gap
    line += `C${n(from + gap / 3)},${n(heights[i - 1]! + (slopes[i - 1]! * gap) / 3)} ${n(from + (gap * 2) / 3)},${n(heights[i]! - (slopes[i]! * gap) / 3)} ${n(from + gap)},${n(heights[i]!)}`
  }
  return { line, area: `${line}L1000,100L0,100Z` }
}
