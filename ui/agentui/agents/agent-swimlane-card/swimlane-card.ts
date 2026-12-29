import type { CardIcon } from '../agent-task-card/fold-card'

export type { CardIcon, CardMenuItem, CardPriority } from '../agent-task-card/fold-card'

export interface LaneAgent {
  /** Seeds the pixel mark */
  id: string
  name: string
  /** Any CSS colour – from the palette by default */
  color?: string
}

export interface LaneStep {
  id: string
  /** Id of the agent who does it */
  agent: string
  label: string
  /** Seconds into the run */
  start: number
  /** Without it the bar grows with the clock */
  end?: number
  icon?: CardIcon
  /** Id of the step, or steps, that hand over to it */
  from?: string | string[]
}

export const PALETTE = ['var(--asw-blue)', 'var(--asw-violet)', 'var(--asw-teal)', 'var(--asw-pink)', 'var(--asw-amber)', 'var(--asw-green)']

const NICE = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 28800, 86400]

/** Seconds between two marks on the scale, so that they are at least `room` px apart */
export function tickStep(pxPerSecond: number, room = 60) {
  return NICE.find(s => s * pxPerSecond >= room) ?? Math.ceil(room / pxPerSecond / 86400) * 86400
}

/** 0:05, 12:30 or 1:02:00 */
export function clockLabel(seconds: number) {
  const s = Math.floor(seconds)
  const two = (n: number) => String(n).padStart(2, '0')
  const m = Math.floor(s / 60)
  return m < 60 ? `${m}:${two(s % 60)}` : `${Math.floor(m / 60)}:${two(m % 60)}:${two(s % 60)}`
}

/** The larger, or the smaller, of two numbers with the corner between them rounded over `k` */
export function softMax(a: number, b: number, k: number) {
  const h = Math.max(0, k - Math.abs(a - b)) / k
  return Math.max(a, b) + (h * h * k) / 4
}
export function softMin(a: number, b: number, k: number) {
  return -softMax(-a, -b, k)
}
