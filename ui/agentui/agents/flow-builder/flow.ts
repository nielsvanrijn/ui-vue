import type { ComputedRef, InjectionKey, Ref } from 'vue'

export type FlowKind = 'trigger' | 'action' | 'agent' | 'branch' | 'wait'
export type FlowIcon = 'webhook' | 'schedule' | 'form' | 'mail' | 'message' | 'slack' | 'database' | 'http' | 'wait' | 'branch' | 'user' | 'task' | 'flash'
export type FlowStatus = 'idle' | 'running' | 'done' | 'failed' | 'skipped'

export interface FlowPath {
  id: string
  label: string
  steps: FlowStep[]
}

export interface FlowStep {
  id: string
  kind: FlowKind
  title: string
  /** The line under the title – "Gmail · from Flo" */
  detail?: string
  /** What it does – the line that shimmers while it runs */
  note?: string
  icon?: FlowIcon
  /** An agent's 3×3 mark, row by row, '1' for a lit square – '111010101'; drawn from the id when left out */
  mark?: string
  /** For an If / else: its paths, side by side */
  paths?: FlowPath[]
}

export interface FlowTemplate {
  kind: FlowKind
  title: string
  detail?: string
  icon?: FlowIcon
  /** Names of the paths of a new If / else */
  paths?: string[]
}

export const ICONS: Record<FlowIcon, string> = {
  webhook: 'i-hugeicons-webhook',
  schedule: 'i-hugeicons-time-schedule',
  form: 'i-hugeicons-note-01',
  mail: 'i-hugeicons-mail-01',
  message: 'i-hugeicons-message-01',
  slack: 'i-hugeicons-slack',
  database: 'i-hugeicons-database',
  http: 'i-hugeicons-globe-02',
  wait: 'i-hugeicons-clock-01',
  branch: 'i-hugeicons-git-branch',
  user: 'i-hugeicons-user',
  task: 'i-hugeicons-checkmark-square-02',
  flash: 'i-hugeicons-flash',
}

export const KIND_LABEL: Record<FlowKind, string> = {
  trigger: 'Trigger',
  action: 'Action',
  agent: 'Agent',
  branch: 'If / else',
  wait: 'Wait',
}

export const STATUS_LABEL: Record<FlowStatus, string> = {
  idle: '',
  running: 'Running',
  done: 'Passed',
  failed: 'Failed',
  skipped: 'Skipped',
}

export const DEFAULT_TEMPLATES: FlowTemplate[] = [
  { kind: 'action', title: 'Send email', detail: 'Gmail', icon: 'mail' },
  { kind: 'action', title: 'Post to Slack', detail: 'Slack', icon: 'slack' },
  { kind: 'agent', title: 'Ask an agent', detail: 'Claude' },
  { kind: 'action', title: 'Create record', detail: 'CRM', icon: 'database' },
  { kind: 'action', title: 'HTTP request', detail: 'POST', icon: 'http' },
  { kind: 'wait', title: 'Wait', detail: '1 day', icon: 'wait' },
  { kind: 'branch', title: 'If / else', detail: 'Add a condition', icon: 'branch', paths: ['Yes', 'No'] },
]

export const DEFAULT_TRIGGERS: FlowTemplate[] = [
  { kind: 'trigger', title: 'Form submitted', detail: 'Signup form', icon: 'form' },
  { kind: 'trigger', title: 'Webhook', detail: 'POST /hooks/new', icon: 'webhook' },
  { kind: 'trigger', title: 'On a schedule', detail: 'Every day at 9:00', icon: 'schedule' },
]

/** Where a list of steps lives: the top level, or a path of a branch */
export interface FlowSlot {
  /** Path id, null for the top level */
  path: string | null
  label: string | null
}

/** Every step in reading order, with the list it sits in */
export function flatten(steps: FlowStep[], path: string | null = null): { step: FlowStep, path: string | null }[] {
  return steps.flatMap(s => [{ step: s, path }, ...(s.paths ?? []).flatMap(p => flatten(p.steps, p.id))])
}

/** Applies `fn` to the list a path id (or null for the top level) points at */
function mapList(steps: FlowStep[], path: string | null, fn: (list: FlowStep[]) => FlowStep[]): FlowStep[] {
  if (path === null) return fn(steps)
  return steps.map(s => !s.paths
    ? s
    : { ...s, paths: s.paths.map(p => (p.id === path ? { ...p, steps: fn(p.steps) } : { ...p, steps: mapList(p.steps, path, fn) })) })
}

export function insertStep(steps: FlowStep[], path: string | null, index: number, step: FlowStep) {
  return mapList(steps, path, list => [...list.slice(0, index), step, ...list.slice(index)])
}

export function moveStep(steps: FlowStep[], path: string | null, id: string, by: number) {
  return mapList(steps, path, (list) => {
    const i = list.findIndex(s => s.id === id)
    const j = i + by
    if (i < 0 || j < 0 || j >= list.length) return list
    const next = [...list]
    next.splice(j, 0, next.splice(i, 1)[0]!)
    return next
  })
}

/** Removes a step; an If / else hands its first path's steps back up */
export function removeStep(steps: FlowStep[], path: string | null, id: string) {
  return mapList(steps, path, list => list.flatMap(s => (s.id !== id ? [s] : s.paths?.[0]?.steps ?? [])))
}

export interface FlowContext {
  status: ComputedRef<Record<string, FlowStatus>>
  selected: ComputedRef<string | null>
  elapsed: (id: string) => number | null
  running: ComputedRef<boolean>
  intro: Ref<boolean>
  toggle: (id: string) => void
  openMenu: (anchor: HTMLElement, path: string | null, index: number) => void
  menuFor: Ref<string | null>
  onStepKey: (e: KeyboardEvent, step: FlowStep, path: string | null) => void
}

export const FLOW: InjectionKey<FlowContext> = Symbol('flow-builder')

export const formatSeconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`
