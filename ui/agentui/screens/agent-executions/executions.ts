export type AexStatus = 'done' | 'running' | 'waiting' | 'failed' | 'queued' | 'blocked' | 'canceled'
export type AexStepState = 'done' | 'running' | 'waiting' | 'failed' | 'queued'

export interface AexAgent {
  id: string
  name: string
  /** Any CSS color, for its mark and its bars */
  color: string
  model?: string
  /** Nine 0/1 values for its pixel mark; one from the id when left out */
  mark?: number[]
}

export interface AexStep {
  label: string
  /** Worked out from the run's status and progress when left out */
  state?: AexStepState
}

export interface AexRun {
  id: string
  title: string
  /** Id of an agent */
  agent: string
  /** What started it, e.g. "Webhook", "Schedule", "Handoff", "Manual" */
  trigger: string
  /** Epoch ms */
  start: number
  /** Epoch ms; left out while it runs */
  end?: number
  status: AexStatus
  /** 0–1 */
  progress: number
  /** Runs it waits on – listed as handoffs in the panel */
  dependsOn?: string[]
  /** In dollars */
  cost?: number
  tokens?: number
  steps?: (string | AexStep)[]
  /** Why it failed */
  error?: string
  /** What a waiting run asks of you */
  ask?: string
  /** Why a blocked run can't start */
  blockedBy?: string
  /** What it does right now */
  activity?: string
}

export const STATUS_LABEL: Record<AexStatus, string> = {
  done: 'Done',
  running: 'Running',
  waiting: 'Needs you',
  failed: 'Failed',
  queued: 'Queued',
  blocked: 'Blocked',
  canceled: 'Canceled',
}

export const SAMPLE_AGENTS: AexAgent[] = [
  { id: 'triage', name: 'Triage agent', color: '#0190fe', model: 'Claude Haiku', mark: [0, 0, 0, 1, 0, 1, 1, 1, 1] },
  { id: 'research', name: 'Research agent', color: '#a651f0', model: 'Claude Sonnet', mark: [1, 1, 1, 0, 1, 0, 1, 0, 1] },
  { id: 'writer', name: 'Writer agent', color: '#f28a2e', model: 'Claude Sonnet', mark: [1, 1, 1, 0, 0, 0, 1, 1, 1] },
  { id: 'qa', name: 'QA reviewer', color: '#ee3e9e', model: 'Claude Haiku', mark: [0, 1, 0, 0, 1, 0, 1, 1, 1] },
  { id: 'billing', name: 'Billing agent', color: '#13b3a0', model: 'GPT-4.1', mark: [1, 1, 1, 0, 1, 0, 1, 1, 1] },
]

// --- The sample: a scripted support team that plays on in real time

interface Script {
  id: string
  title: string
  agent: string
  trigger: string
  /** Seconds after the sample's start */
  at: number
  /** Seconds it takes */
  dur: number
  after?: string[]
  cost: number
  tokens: number
  steps: string[]
  /** Holds for a person at this share of the run */
  ask?: { at: number, text: string }
  fail?: string
}

const TRIAGE = ['Read ticket', 'Classify', 'Route']
const REPLY = ['Draft reply', 'Check tone', 'Send']
const REVIEW = ['Read reply', 'Check facts', 'Sign off']

function ticket(n: number, what: string, at: number, extra?: { billing?: string }): Script[] {
  const short = what.toLowerCase()
  const out: Script[] = [
    { id: `t${n}`, title: `Ticket #${n} · ${what}`, agent: 'triage', trigger: 'Webhook', at, dur: 2, cost: 0.004, tokens: 290, steps: TRIAGE },
  ]
  let prev = `t${n}`
  let t = at + 2
  if (extra?.billing) {
    out.push({ id: `p${n}`, title: `${extra.billing} · plan #${n}`, agent: 'billing', trigger: 'Handoff', at: t + 1, dur: 4, after: [prev], cost: 0.03, tokens: 2100, steps: ['Check plan', 'Work out the amount', 'Update billing'] })
    prev = `p${n}`
    t += 5
  }
  out.push(
    { id: `r${n}`, title: `Reply · ${short} #${n}`, agent: 'writer', trigger: 'Handoff', at: t, dur: 4, after: [prev], cost: 0.02, tokens: 1600, steps: REPLY },
    { id: `q${n}`, title: `Review reply #${n}`, agent: 'qa', trigger: 'Handoff', at: t + 4, dur: 3, after: [`r${n}`], cost: 0.01, tokens: 900, steps: REVIEW },
  )
  return out
}

const SCRIPT: Script[] = [
  { id: 'digest', title: 'Weekly support digest', agent: 'writer', trigger: 'Schedule', at: 0, dur: 9, cost: 0.06, tokens: 5200, steps: ['Collect tickets', 'Find themes', 'Write digest'] },
  { id: 't4821', title: 'Ticket #4821 · Refund request', agent: 'triage', trigger: 'Webhook', at: 5, dur: 2, cost: 0.004, tokens: 310, steps: TRIAGE },
  { id: 'a1', title: 'Look up order #1043', agent: 'research', trigger: 'Handoff', at: 7, dur: 5, after: ['t4821'], cost: 0.03, tokens: 2600, steps: ['Find order', 'Check delivery', 'Summarize'] },
  { id: 'qd', title: 'Review digest', agent: 'qa', trigger: 'Handoff', at: 9, dur: 4, after: ['digest'], cost: 0.01, tokens: 1100, steps: REVIEW },
  { id: 't4822', title: 'Ticket #4822 · Parcel missing', agent: 'triage', trigger: 'Webhook', at: 10, dur: 2, cost: 0.004, tokens: 285, steps: TRIAGE },
  { id: 'b1', title: 'Refund $240 · order #1043', agent: 'billing', trigger: 'Handoff', at: 11, dur: 5, after: ['a1'], cost: 0.05, tokens: 4300, steps: ['Check policy', 'Approve refund', 'Issue refund'], ask: { at: 0.4, text: 'The refund is $240 – over the $200 an agent may give on its own.' } },
  { id: 'c1', title: 'Carrier tracking #4822', agent: 'research', trigger: 'Handoff', at: 12, dur: 5, after: ['t4822'], cost: 0.07, tokens: 8600, steps: ['Plan search', 'Call tools', 'Summarize'], fail: 'DHL tracking API answered 504 Gateway Timeout – gave up after 3 tries' },
  { id: 'scan', title: 'Competitor pricing scan', agent: 'research', trigger: 'Schedule', at: 19, dur: 15, cost: 0.11, tokens: 12400, steps: ['List competitors', 'Read pricing pages', 'Compare', 'Write notes'] },
  ...ticket(4826, 'Invoice copy', 17),
  { id: 'rp', title: 'Reply · parcel #4822', agent: 'writer', trigger: 'Handoff', at: 22, dur: 4, after: ['c1'], cost: 0.02, tokens: 1500, steps: REPLY },
  ...ticket(4827, 'Change address', 21),
  { id: 'rr', title: 'Reply · refund #4821', agent: 'writer', trigger: 'Handoff', at: 24, dur: 5, after: ['b1'], cost: 0.02, tokens: 1700, steps: REPLY },
  { id: 'qr', title: 'Review reply #4821', agent: 'qa', trigger: 'Handoff', at: 29, dur: 3, after: ['rr'], cost: 0.01, tokens: 880, steps: REVIEW },
  ...ticket(4828, 'Damaged item', 25),
  ...ticket(4825, 'Cancel', 25, { billing: 'Proration' }),
  ...ticket(4829, 'Where is my parcel?', 29),
  ...ticket(4830, 'Upgrade plan', 33),
  ...ticket(4831, 'Refund request', 37),
  ...ticket(4832, 'Invoice copy', 41),
  ...ticket(4833, 'Change address', 45),
]
SCRIPT.sort((a, b) => a.at - b.at)
// Tickets keep their own titles where the script names them differently
for (const s of SCRIPT) if (s.id === 't4825') s.title = 'Ticket #4825 · Cancel plan'

/** How far into the sample the screen opens, in seconds */
export const SAMPLE_OFFSET = 7.2
/** The sample plays faster than real time, as the original's preview does */
export const SAMPLE_SPEED = 1.6
// Runs with a handoff show up this long before they start
const LOOKAHEAD = 8000
// A sample run that waits on you decides itself after this long, so the sample keeps playing
export const SAMPLE_AUTO_DECIDE = 8500

interface SimRun {
  s: Script
  started?: number
  paused: number
  waitingSince?: number
  decided?: 'approved' | 'rejected'
  failed?: number
  retried: number
  ended?: number
  canceled?: boolean
}

/** A live copy of the sample; `runs(now)` gives the runs as they stand */
export function createSample(t0: number) {
  const sims = new Map<string, SimRun>(SCRIPT.map(s => [s.id, { s, paused: 0, retried: 0 }]))
  const extra: SimRun[] = []
  const order = () => [...SCRIPT.map(s => sims.get(s.id)!), ...extra]

  function step(now: number) {
    for (const r of order()) {
      const { s } = r
      if (r.ended != null || r.canceled) continue
      if (r.started == null) {
        const planned = t0 + s.at * 1000
        const deps = (s.after ?? []).map(id => sims.get(id)!).filter(Boolean)
        if (deps.some(d => d.ended == null || d.canceled)) continue
        const ready = Math.max(planned, ...deps.map(d => d.ended!))
        if (now < ready) continue
        // Fall through, so a run that started and ended between two ticks is done at once
        r.started = ready
      }
      if (r.failed != null) continue
      const elapsed = now - r.started - r.paused
      const dur = s.dur * 1000
      if (s.ask && !r.decided && elapsed >= s.ask.at * dur) {
        r.waitingSince ??= r.started + r.paused + s.ask.at * dur
        if (now - r.waitingSince >= SAMPLE_AUTO_DECIDE) decide(r.s.id, 'approved', r.waitingSince + SAMPLE_AUTO_DECIDE)
        continue
      }
      if (elapsed >= dur) {
        if (s.fail && !r.retried) r.failed = r.started + r.paused + dur
        else r.ended = r.started + r.paused + dur
      }
    }
  }

  function decide(id: string, d: 'approved' | 'rejected', at: number) {
    const r = sims.get(id)
    if (!r || r.waitingSince == null || r.decided) return
    r.decided = d
    r.paused += at - r.waitingSince
    r.waitingSince = undefined
    if (d === 'rejected') {
      r.canceled = true
      r.ended = at
    }
  }

  function retry(id: string, now: number) {
    const r = sims.get(id)
    if (!r || r.failed == null) return
    r.failed = undefined
    r.retried++
    r.started = now
    r.paused = 0
  }

  function runNow(now: number) {
    const n = extra.length + 1
    const s: Script = { id: `m${n}`, title: n > 1 ? `Weekly support digest · run ${n}` : 'Weekly support digest · rerun', agent: 'writer', trigger: 'Manual', at: (now - t0) / 1000, dur: 9, cost: 0.06, tokens: 5200, steps: ['Collect tickets', 'Find themes', 'Write digest'] }
    const r: SimRun = { s, paused: 0, retried: 0, started: now }
    sims.set(s.id, r)
    extra.push(r)
    return s.id
  }

  function runs(now: number): AexRun[] {
    step(now)
    const out: AexRun[] = []
    for (const r of order()) {
      const { s } = r
      const base = { id: s.id, title: s.title, agent: s.agent, trigger: s.trigger, dependsOn: s.after, steps: s.steps }
      const dur = s.dur * 1000
      const share = (k: number) => ({ cost: s.cost * k, tokens: Math.round(s.tokens * k) })
      if (r.started == null) {
        const planned = t0 + s.at * 1000
        const deps = (s.after ?? []).map(id => sims.get(id)!)
        const failedDep = deps.find(d => d.failed != null || d.canceled || d.waitingSince != null)
        if (failedDep && now >= planned - LOOKAHEAD) {
          const why = failedDep.waitingSince != null ? 'needs you' : failedDep.canceled ? 'was canceled' : 'failed'
          out.push({ ...base, start: Math.max(now, planned), end: Math.max(now, planned) + dur, status: 'blocked', progress: 0, blockedBy: `Waits on ${failedDep.s.title}, which ${why}`, ...share(0) })
          continue
        }
        if (!deps.length || now < planned - LOOKAHEAD || deps.some(d => d.started == null)) continue
        // As in the original, only runs queued at the opening frame show early; later ones appear when they start
        if (s.at > SAMPLE_OFFSET + 2) continue
        const ends = deps.map(d => d.ended ?? d.started! + d.paused + d.s.dur * 1000)
        const start = Math.max(planned, ...ends, now)
        out.push({ ...base, start, end: start + dur, status: 'queued', progress: 0, ...share(0) })
        continue
      }
      if (r.canceled) {
        out.push({ ...base, start: r.started, end: r.ended, status: 'canceled', progress: Math.min(1, (r.ended! - r.started - r.paused) / dur), ...share(0.4) })
        continue
      }
      if (r.failed != null) {
        out.push({ ...base, start: r.started, end: r.failed, status: 'failed', progress: 1, error: s.fail, steps: s.steps.map((label, i) => ({ label, state: i < s.steps.length - 1 ? 'done' : 'failed' })), ...share(1) })
        continue
      }
      if (r.ended != null) {
        out.push({ ...base, start: r.started, end: r.ended, status: 'done', progress: 1, ...share(1) })
        continue
      }
      if (r.waitingSince != null) {
        out.push({ ...base, start: r.started, status: 'waiting', progress: s.ask!.at, ask: s.ask!.text, ...share(s.ask!.at) })
        continue
      }
      const p = Math.min(0.999, Math.max(0, (now - r.started - r.paused) / dur))
      out.push({ ...base, start: r.started, status: 'running', progress: p, ...share(p) })
    }
    return out
  }

  return { runs, decide: (id: string, d: 'approved' | 'rejected', now: number) => decide(id, d, now), retry, runNow }
}

// --- Formatting

const pad = (n: number) => String(n).padStart(2, '0')
export function clock(ms: number) {
  const d = new Date(ms)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}
export function duration(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  return `${Math.floor(s / 60)}m ${pad(s % 60)}s`
}
export function ago(ms: number) {
  const s = Math.round(ms / 1000)
  if (s < 2) return 'now'
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  return `${Math.floor(s / 3600)}h ago`
}
export function usd(v: number) {
  return v < 0.01 ? '<$0.01' : `$${v.toFixed(2)}`
}
export function tokens(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k tokens` : `${n} tokens`
}
