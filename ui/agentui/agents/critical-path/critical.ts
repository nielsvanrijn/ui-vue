export type SpanKind = 'llm' | 'tool' | 'agent'

export interface CriticalLane {
  id: string
  name: string
  model?: string
  /** Iconify name for the logo at the end of the lane head */
  logo?: string
  logoClass?: string
  /** Any CSS color for the lane's mark */
  color?: string
  /** A person instead of an agent – a full mark */
  person?: boolean
  /** The mark's nine squares, row by row (1 on, 0 off); derived from the id when left out */
  pattern?: number[]
}

export interface CriticalSpan {
  id: string
  name: string
  lane: string
  kind: SpanKind
  /** In ms */
  duration: number
  /** When it really started, in ms from the start of the run */
  start?: number
  /** The spans it waits for */
  deps?: string[]
  /** Iconify name shown before the name */
  logo?: string
  logoClass?: string
  /** Background of a small rounded tile behind the logo */
  logoBg?: string
  detail?: string
  failed?: boolean
}

export interface WhatIf {
  durations: Record<string, number>
  lanes: Record<string, string>
  end: number
  baseEnd: number
  critical: string[]
}

export interface Placed {
  id: string
  start: number
  end: number
  wait: number
  /** The span this one waited on last, if any */
  after: string | null
  slack: number
}

export interface Schedule {
  spans: Map<string, Placed>
  end: number
  critical: string[]
}

/**
 * Every span starts when the last of its deps and the span before it on its lane end, plus the wait it
 * really had. Cycles and unknown ids are ignored.
 */
export function schedule(spans: CriticalSpan[], durations: Record<string, number>, lanes: Record<string, string>, waits: Record<string, number>, order: string[]): Schedule {
  const byId = new Map(spans.map(s => [s.id, s]))
  const laneOf = (s: CriticalSpan) => lanes[s.id] ?? s.lane
  const dur = (s: CriticalSpan) => Math.max(0, durations[s.id] ?? s.duration)
  // A lane runs its spans in their original order
  const prevOnLane = new Map<string, string>()
  const lastOnLane = new Map<string, string>()
  for (const id of order) {
    const s = byId.get(id)
    if (!s) continue
    const lane = laneOf(s)
    const p = lastOnLane.get(lane)
    if (p) prevOnLane.set(id, p)
    lastOnLane.set(lane, id)
  }
  const preds = (s: CriticalSpan) => [...(s.deps ?? []).filter(d => byId.has(d) && d !== s.id), ...(prevOnLane.has(s.id) ? [prevOnLane.get(s.id)!] : [])]

  const placed = new Map<string, Placed>()
  const visiting = new Set<string>()
  const place = (s: CriticalSpan): Placed => {
    const done = placed.get(s.id)
    if (done) return done
    visiting.add(s.id)
    let earliest = 0
    let after: string | null = null
    for (const d of preds(s)) {
      if (visiting.has(d)) continue
      const p = place(byId.get(d)!)
      if (p.end > earliest || (p.end === earliest && !after)) {
        earliest = p.end
        after = d
      }
    }
    visiting.delete(s.id)
    const wait = waits[s.id] ?? 0
    const start = earliest + wait
    const out: Placed = { id: s.id, start, end: start + dur(s), wait, after, slack: 0 }
    placed.set(s.id, out)
    return out
  }
  spans.forEach(place)

  let end = 0
  let last: string | null = null
  for (const p of placed.values()) {
    if (p.end > end) {
      end = p.end
      last = p.id
    }
  }

  // Slack: how much later a span may end before the run ends later
  const succ = new Map<string, string[]>()
  for (const s of spans) for (const d of preds(s)) succ.set(d, [...(succ.get(d) ?? []), s.id])
  const latest = new Map<string, number>()
  const late = (id: string, seen = new Set<string>()): number => {
    if (latest.has(id)) return latest.get(id)!
    if (seen.has(id)) return end
    seen.add(id)
    let v = end
    for (const n of succ.get(id) ?? []) {
      const p = placed.get(n)!
      v = Math.min(v, late(n, seen) - (p.end - p.start) - p.wait)
    }
    latest.set(id, v)
    return v
  }
  for (const p of placed.values()) p.slack = Math.max(0, late(p.id) - p.end)

  const critical: string[] = []
  for (let id = last; id && !critical.includes(id); id = placed.get(id)?.after ?? null) critical.unshift(id)
  return { spans: placed, end, critical }
}

/** The waits a run really had: its starts minus when each span could have started */
export function realWaits(spans: CriticalSpan[], order: string[]) {
  const waits: Record<string, number> = {}
  // Each pass settles one more level of predecessors
  for (let pass = 0; pass <= spans.length; pass++) {
    const s = schedule(spans, {}, {}, waits, order)
    let changed = false
    for (const span of spans) {
      if (span.start == null) continue
      const next = Math.max(0, (waits[span.id] ?? 0) + span.start - s.spans.get(span.id)!.start)
      if (Math.abs(next - (waits[span.id] ?? 0)) > 0.5) changed = true
      waits[span.id] = next
    }
    if (!changed) break
  }
  return waits
}

export function formatDuration(ms: number) {
  const a = Math.abs(ms)
  if (a < 60_000) {
    const s = a / 1000
    return `${s < 10 ? +s.toFixed(1) : Math.round(s)} s`
  }
  const total = Math.round(a / 1000)
  return `${Math.floor(total / 60)}m ${String(total % 60).padStart(2, '0')}s`
}

export function tickLabel(ms: number) {
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  return s % 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s / 60}m`
}

/** A tick step that gives about four to six ticks */
export function tickStep(span: number) {
  const steps = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600].map(s => s * 1000)
  return steps.find(s => span / s <= 6) ?? 600_000
}
