import type { ComputedRef, InjectionKey, Ref } from 'vue'
import { formatDuration, type TraceSpan } from './trace'

export interface Row {
  span: TraceSpan
  level: number
  parent: string | null
  hasChildren: boolean
  descendants: number
  cost: number
  tokensIn: number
  tokensOut: number
  marks: TraceSpan[]
}

/** What a row reads from the trace around it */
export interface TraceRows {
  byId: ComputedRef<Map<string, Row>>
  now: Readonly<Ref<number>>
  hidden: ComputedRef<Set<string>>
  folded: ComputedRef<Set<string>>
  open: ComputedRef<string | null>
  tab: ComputedRef<string | undefined>
  slowest: ComputedRef<string | null>
  kindLabel: (r: Row) => string
  formatCost: (amount: number) => string
  icon: () => ((props: { span: TraceSpan, size: number }) => unknown) | undefined
  onKey: (e: KeyboardEvent, r: Row) => void
  onFocus: (id: string) => void
  onClick: (id: string) => void
  fold: (id: string, fold: boolean) => void
}
export const traceRowsKey: InjectionKey<TraceRows> = Symbol('trace-rows')

export const durationOf = (s: TraceSpan, now: number) => (s.end ?? Math.max(s.start, now)) - s.start

export function metaOf(r: Row, now: number, formatCost: (amount: number) => string) {
  return `${formatDuration(durationOf(r.span, now))}${r.cost > 0 ? ` · ${formatCost(r.cost)}` : ''}`
}

function sameSpan(a: TraceSpan, b: TraceSpan) {
  if (a === b) return true
  const keys = Object.keys(a) as (keyof TraceSpan)[]
  return keys.length === Object.keys(b).length && keys.every(k => k === 'children' || a[k] === b[k])
}

/** The tree comes in anew with every tick; a row that shows the same keeps its old object and does not render */
export function sameRow(a: Row, b: Row) {
  return a.level === b.level && a.parent === b.parent && a.hasChildren === b.hasChildren && a.descendants === b.descendants
    && a.cost === b.cost && a.tokensIn === b.tokensIn && a.tokensOut === b.tokensOut
    && sameSpan(a.span, b.span) && a.marks.length === b.marks.length && a.marks.every((m, i) => sameSpan(m, b.marks[i]!))
}
