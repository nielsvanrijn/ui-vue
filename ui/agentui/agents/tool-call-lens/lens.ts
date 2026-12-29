export type CallOutcome = 'ok' | 'slow' | 'error' | 'denied'

export interface ToolCall {
  /** When it ran, as a timestamp in ms */
  t: number
  /** How long it took */
  ms: number
  /** How it ended – left out, it is slow from `slowAfter` on, else OK */
  outcome?: CallOutcome
  /** Which tool it was */
  tool?: string
}

export interface ToolCallNote {
  from: number
  to: number
  text: string
}

export interface ToolCallWindow {
  from: number
  to: number
  calls: ToolCall[]
  p50: number
  p95: number
  /** The p95 of a usual stretch outside the window; undefined when there is too little to tell */
  usualP95?: number
  errors: number
}

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

/** Nearest rank */
export function quantile(values: number[], q: number) {
  if (!values.length) return 0
  const list = [...values].sort((a, b) => a - b)
  return list[Math.min(list.length - 1, Math.max(0, Math.ceil(q * list.length) - 1))]!
}

/** The middle of the p95s of many short stretches outside the window, so one burst doesn't skew it */
export function usual(calls: ToolCall[], start: number, end: number, w: { from: number, to: number }) {
  const n = 56
  const size = (end - start) / n
  if (size <= 0) return undefined
  const stretches: number[][] = Array.from({ length: n }, () => [])
  for (const c of calls) {
    if (c.t >= w.from && c.t <= w.to) continue
    stretches[Math.min(n - 1, Math.floor((c.t - start) / size))]?.push(c.ms)
  }
  const p95s = stretches.filter(s => s.length >= 5).map(s => quantile(s, 0.95))
  return p95s.length >= 3 ? quantile(p95s, 0.5) : undefined
}

export function split(ms: number): { value: string, unit: string } {
  if (ms < 10_000) return { value: String(Math.round(ms)), unit: 'ms' }
  if (ms < 10 * MINUTE) return { value: (ms / 1000).toFixed(1), unit: 's' }
  return { value: (ms / MINUTE).toFixed(1), unit: 'min' }
}
export const said = (ms: number) => `${split(ms).value} ${split(ms).unit}`

/** 1 – 2.5 – 5 steps that fit the scale, thinned out until they have room */
export function latencyTicks(lo: number, hi: number, height: number) {
  const all: { ms: number, lead: number }[] = []
  for (let e = -1; e < 8; e++) for (const lead of [1, 2.5, 5]) all.push({ ms: lead * 10 ** e, lead })
  const px = height / Math.log(hi / lo)
  const inside = all.filter(t => Math.log(t.ms / lo) * px > 8 && Math.log(hi / t.ms) * px > 8)
  if (px * Math.log(2) >= 16) return inside.map(t => t.ms)
  const few = inside.filter(t => t.lead === 1)
  return (few.length > 1 ? few : inside).map(t => t.ms)
}
export const tickLabel = (ms: number) => (ms < 1000 ? `${ms}ms` : `${ms / 1000}s`)

/** Minutes a zone is ahead of UTC at that moment */
function ahead(t: number, zone?: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
  }).formatToParts(t)
  const v = (type: string) => Number(parts.find(p => p.type === type)?.value)
  return Math.round((Date.UTC(v('year'), v('month') - 1, v('day'), v('hour'), v('minute')) - t) / MINUTE)
}

export interface TimeTick { t: number, text: string }
/** Days in the middle of their day, hours and dates at their moment */
export function timeTicks(start: number, end: number, width: number, zone?: string): TimeTick[] {
  const span = end - start
  if (span <= 0 || width <= 0) return []
  const fit = (step: number) => (step / span) * width
  const floorTo = (step: number) => {
    const off = ahead(start, zone) * MINUTE
    return Math.floor((start + off) / step) * step - off
  }
  const out: TimeTick[] = []
  if (span > 2 * DAY && span <= 10 * DAY) {
    const day = new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short' })
    const every = Math.max(1, Math.ceil(30 / fit(DAY)))
    for (let t = floorTo(DAY), i = 0; t < end; t += DAY, i++) {
      const from = Math.max(start, t)
      const to = Math.min(end, t + DAY)
      if (i % every === 0 && ((to - from) / span) * width >= 26) out.push({ t: (from + to) / 2, text: day.format(t + DAY / 2) })
    }
    return out
  }
  const steps = span > 2 * DAY ? [1, 2, 5, 7, 14, 30, 90].map(d => d * DAY) : [1, 5, 10, 15, 30, 60, 120, 180, 240, 360, 720].map(m => m * MINUTE)
  const step = steps.find(s => fit(s) >= 58) ?? steps.at(-1)!
  const format = span > 2 * DAY
    ? new Intl.DateTimeFormat('en-US', { timeZone: zone, month: 'short', day: 'numeric' })
    : new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  for (let t = floorTo(step); t <= end; t += step) {
    const x = ((t - start) / span) * width
    if (x >= 16 && x <= width - 16) out.push({ t, text: format.format(t) })
  }
  return out
}

/** The step a window's edges snap to: about half an hour over a week */
export function snapOf(span: number) {
  return [1, 5, 15, 30, 60, 120, 180, 360].map(m => m * MINUTE).find(s => s >= span / 340) ?? 6 * HOUR
}

export function momentFormat(span: number, zone?: string) {
  const time: Intl.DateTimeFormatOptions = { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
  const clock = new Intl.DateTimeFormat('en-US', time)
  const day = span <= 26 * HOUR
    ? null
    : new Intl.DateTimeFormat('en-US', span <= 8 * DAY ? { timeZone: zone, weekday: 'short' } : { timeZone: zone, month: 'short', day: 'numeric' })
  return (t: number) => (day ? `${day.format(t)} ${clock.format(t)}` : clock.format(t))
}
