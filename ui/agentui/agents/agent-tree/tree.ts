import type { Component, ComputedRef, InjectionKey, Ref } from 'vue'

/** An Iconify name with a colour, for brand marks that are single-colour */
export interface TreeBrandIcon { icon: string, color?: string }

export type TreeStatus = 'queued' | 'running' | 'waiting' | 'done' | 'failed' | 'stopped'

export interface TreeAgent {
  id: string
  name: string
  task: string
  model?: string
  /** Iconify name (optionally with a colour) or a component for the mark on the card */
  avatar?: string | TreeBrandIcon | Component
  /** Small marks before the task, shown as overlapping tiles */
  tools?: (string | TreeBrandIcon | Component)[]
  status: TreeStatus
  /** What a waiting agent needs you to decide */
  ask?: string
  /** What went wrong for a failed one */
  error?: string
  /** The agent's own cost – cards with children show the branch */
  cost?: number
  /** ms since epoch */
  started?: number
  ended?: number
  children?: TreeAgent[]
}

export type TreeAction = 'approve' | 'reject' | 'retry' | 'dismiss'

export function toolIcon(t: string | TreeBrandIcon | Component): TreeBrandIcon | undefined {
  if (typeof t === 'string') return { icon: t }
  return typeof (t as TreeBrandIcon).icon === 'string' ? t as TreeBrandIcon : undefined
}

export function dollars(n: number) {
  return n > 0 && n < 0.005 ? '<$0.01' : `$${n.toFixed(2)}`
}

export function took(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}

export const STATUS = {
  queued: { label: 'Queued', icon: 'i-lucide-circle-dashed', cls: 'agt-tone-idle' },
  running: { label: 'Running', icon: 'i-lucide-loader-circle', cls: 'agt-tone-run' },
  waiting: { label: 'Needs you', icon: 'i-hugeicons-clock-01', cls: 'agt-tone-warn' },
  done: { label: 'Done', icon: 'i-hugeicons-tick-02', cls: 'agt-tone-ok' },
  failed: { label: 'Failed', icon: 'i-hugeicons-alert-02', cls: 'agt-tone-fail' },
  stopped: { label: 'Stopped', icon: 'i-lucide-circle-stop', cls: 'agt-tone-idle' },
} as const

/** What a card reads from the tree around it */
export interface TreeContext {
  byId: ComputedRef<Map<string, TreeAgent>>
  folded: ComputedRef<Set<string>>
  /** Id of the agent whose "needs you" or "failed" window is open */
  windowId: Ref<string | null>
  clickable: ComputedRef<boolean>
  select: (a: TreeAgent, e?: KeyboardEvent) => void
  toggleFold: (a: TreeAgent) => void
  resolve: (a: TreeAgent, action: TreeAction) => void
  timeOf: (a: TreeAgent) => string
  costOf: (a: TreeAgent) => string
}
export const treeKey: InjectionKey<TreeContext> = Symbol('agent-tree')

export function branchCost(a: TreeAgent): number {
  return (a.cost ?? 0) + (a.children ?? []).reduce((s, c) => s + branchCost(c), 0)
}
export function climbing(a: TreeAgent): boolean {
  return a.status === 'running' || (a.children ?? []).some(climbing)
}

/** The same card, apart from its running cost and time */
export function sameCard(a: TreeAgent, b: TreeAgent) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)] as (keyof TreeAgent)[])
  return a.children?.length === b.children?.length && [...keys].every(k => k === 'children' || k === 'cost' || a[k] === b[k])
}
