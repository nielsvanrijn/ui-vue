export interface CrewLead {
  name: string
  /** Iconify name of the logo; or use the `lead-mark` slot */
  icon?: string
  /** What it is at, in one line */
  doing: string
}

export interface CrewHelper {
  id: string
  name: string
  /** Iconify name of the logo; or use the `helper-mark` slot */
  icon?: string
  task: string
  steps: number
  /** Finished steps; a fraction fills the current square */
  done: number
  /** What it does right now, with the logo of its tool; or use the `action-mark` slot */
  action?: { icon?: string, text: string }
  /** A short number at the end of the row */
  note?: string
  /** Name of the agent it waits for */
  waitsFor?: string
  /** The last thing said, by or to this helper */
  message?: { from: string, text: string }
  /** Any CSS colour; by default blue, violet, amber, teal and rose in turn */
  tone?: string
}

export type CrewState = 'waiting' | 'working' | 'done'

export const stateOf = (h: CrewHelper): CrewState => h.done >= h.steps ? 'done' : h.waitsFor ? 'waiting' : 'working'

export const finished = (h: CrewHelper) => Math.min(h.steps, Math.floor(h.done + 1e-6))

/** 0 before `from`, 1 after `to`, smooth in between */
export function ramp(v: number, from: number, to: number) {
  const x = Math.min(1, Math.max(0, (v - from) / (to - from)))
  return x * x * (3 - 2 * x)
}

export const lerp = (a: number, b: number, p: number) => a + (b - a) * p
