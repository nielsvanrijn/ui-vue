export interface RewindTask {
  id: string
  label: string
  /** Seconds on the run's clock */
  start: number
  end: number
  failed?: boolean
  /** Iconify name shown before the label */
  tool?: string
  /** Tokens it reads into the context */
  tokens?: number
}

export interface RewindCheckpoint { id: string, at: number, label: string }

export interface RewindBranch {
  id: string
  name: string
  /** The attempt it was rewound from */
  parent?: string
  /** The parent's checkpoint it starts again from */
  checkpoint?: string
  tasks: RewindTask[]
  checkpoints?: RewindCheckpoint[]
  result?: { ok: boolean, label: string }
  /** Any CSS color; the palette in turn when left out */
  tone?: string
  /** Tokens it starts with, e.g. the system prompt */
  base?: number
}

export const PALETTE = ['#0190fe', '#a651f0', '#13b3a0', '#f2913d', '#ec4899', '#22c55e']

/** 2k, 119k, 1.3M */
export function tokens(n: number) {
  if (!Number.isFinite(n) || n <= 0) return '0'
  if (n < 1000) return String(Math.round(n))
  if (n < 1_000_000) return `${Math.round(n / 1000)}k`
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
}

export function clock(s: number) {
  const t = Math.max(0, Math.floor(s + 1e-6))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

export type Phase = 'rewind' | 'restore' | 'fork' | 'run' | 'done'
export interface PlayState { k: number, phase: Phase, p: number, t: number }

/** Real-time lengths of the moments between runs, in ms */
export const HOLD = { fail: 200, sweep: 1050, restore: 250, fork: 600, done: 3600, fade: 450 }

export interface Segment { k: number, phase: Phase, ms: number, from: number, to: number }

/** The whole play as segments: each rewind sweeps back, rests on the checkpoint, steps down, then runs */
export function segmentsOf(starts: number[], ends: number[], speed: number): Segment[] {
  const out: Segment[] = []
  starts.forEach((start, k) => {
    if (k > 0) {
      const prevEnd = ends[k - 1]!
      out.push({ k, phase: 'rewind', ms: HOLD.fail + HOLD.sweep, from: prevEnd, to: start })
      out.push({ k, phase: 'restore', ms: HOLD.restore, from: start, to: start })
      out.push({ k, phase: 'fork', ms: HOLD.fork, from: start, to: start })
    }
    out.push({ k, phase: 'run', ms: Math.max(1, ((ends[k]! - start) / speed) * 1000), from: start, to: ends[k]! })
  })
  const last = Math.max(0, starts.length - 1)
  out.push({ k: last, phase: 'done', ms: HOLD.done + HOLD.fade, from: ends[last] ?? 0, to: ends[last] ?? 0 })
  return out
}

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)

export function stateAt(segs: Segment[], ms: number): PlayState {
  let rest = ms
  for (const s of segs) {
    if (rest < s.ms) {
      const p = rest / s.ms
      if (s.phase === 'rewind') {
        const q = Math.max(0, (rest - HOLD.fail) / HOLD.sweep)
        return { k: s.k, phase: s.phase, p, t: s.from + (s.to - s.from) * ease(q) }
      }
      return { k: s.k, phase: s.phase, p, t: s.from + (s.to - s.from) * p }
    }
    rest -= s.ms
  }
  const last = segs[segs.length - 1]!
  return { k: last.k, phase: 'done', p: 1, t: last.to }
}

/** An agent's own 3×3 pattern, mirrored left to right, from its id – never fewer than five squares */
export function pattern(id: string) {
  let h = 2166136261
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0
  for (let k = 0; k < 32; k++) {
    const cells = [0, 1, 2].flatMap((r) => {
      const a = (h >> (r * 2)) & 1
      const b = (h >> (r * 2 + 1)) & 1
      return [a, b, a]
    })
    if (cells.filter(Boolean).length >= 5 && cells[4]) return cells
    h = Math.imul(h ^ (h >>> 13), 1103515245) >>> 0
  }
  return [1, 0, 1, 1, 1, 1, 1, 0, 1]
}
