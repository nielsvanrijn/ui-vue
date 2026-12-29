export type HealthState = 'healthy' | 'unstable' | 'failing'

export interface HealthSlot {
  /** Start of this stretch, in ms since 1970 – also what tells the bars apart */
  time: number
  /** Runs in it; 0 for a stretch without runs */
  runs: number
  failed: number
  /** Average response time in ms */
  ms?: number
  /** What went wrong, in two to four words */
  note?: string
}

export interface HealthAgent {
  id: string
  name: string
  /** One stretch of time each, the oldest first */
  slots: HealthSlot[]
  /** Read from the last three slots by default */
  status?: HealthState
  /** Any CSS colour for the pixel mark */
  color?: string
  /** Iconify name of a logo to show instead of the pixel mark */
  logo?: string
}

/** One bar: how much of it failed, and how bad that is */
export interface HealthBar { runs: number, rate: number, tone: HealthState }

const FAILING = 0.1
const UNSTABLE = 0.03

export function toneOf(rate: number): HealthState {
  return rate >= FAILING ? 'failing' : rate >= UNSTABLE ? 'unstable' : 'healthy'
}

export function totals(slots: HealthSlot[]) {
  let runs = 0
  let failed = 0
  let ms = 0
  let timed = 0
  for (const s of slots) {
    runs += s.runs
    failed += s.failed
    if (s.ms != null && s.runs) {
      ms += s.ms * s.runs
      timed += s.runs
    }
  }
  return { runs, failed, ms: timed ? ms / timed : undefined }
}

export function stateOf(agent: HealthAgent): HealthState {
  if (agent.status) return agent.status
  const t = totals(agent.slots.slice(-3))
  return t.runs ? toneOf(t.failed / t.runs) : 'healthy'
}

/** Rounded down, so one failed run never reads as 100% */
export function percent(runs: number, failed: number) {
  if (!runs) return '–'
  if (!failed) return '100%'
  return `${(Math.floor((1 - failed / runs) * 1000) / 10).toFixed(1)}%`
}

export function duration(ms: number) {
  if (ms < 1000) return `${Math.round(ms)}ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`
}

export function plural(n: number, word: string) {
  return `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`
}

export function titleOf(agents: { name: string, state: HealthState }[]) {
  if (!agents.length) return 'No agents yet'
  for (const state of ['failing', 'unstable'] as const) {
    const hit = agents.filter(a => a.state === state)
    if (hit.length === 1) return `${hit[0]!.name} is ${state}`
    if (hit.length) return hit.length === agents.length ? `All agents ${state}` : `${hit.length} agents are ${state}`
  }
  return agents.length === 1 ? `${agents[0]!.name} is healthy` : 'All agents healthy'
}

const HOUR = 3_600_000
/** Clock times within a day, dates with them beyond it, dates alone for a bar per day */
export function timeFormat(times: number[]) {
  const span = times.length > 1 ? times.at(-1)! - times[0]! : 0
  const step = times.length > 1 ? span / (times.length - 1) : 0
  const clock: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }
  const day: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
  const options = step >= 20 * HOUR ? day : span > 24 * HOUR ? { ...day, ...clock } : clock
  const format = new Intl.DateTimeFormat('en-US', options)
  return (time: number) => format.format(time)
}
