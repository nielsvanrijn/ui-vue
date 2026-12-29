import { onBeforeUnmount, ref } from 'vue'

/** Follow the theme and dark mode */
export type SignalColor = 'blue' | 'purple' | 'teal' | 'pink' | 'amber' | 'orange' | 'red' | 'green'

export interface SignalAgent {
  /** Its pixel mark comes from the id */
  id: string
  name: string
  color?: SignalColor
  /** The mark twinkles while it works */
  working?: boolean
}

export interface LaneTask {
  id: string
  label: string
  /** Id of the agent whose lane it is in */
  agent: string
  /** Any unit, as long as `end` and `now` use it too */
  start: number
  end: number
  /** Id of the task it was handed over from */
  from?: string
  /** For the window, e.g. "1:30" */
  took?: string
}
export interface LanesView { type: 'lanes', agents: SignalAgent[], tasks: LaneTask[], now?: number }

export interface TrendView {
  type: 'trend'
  points: number[]
  /** What changed, at the index of a point */
  change?: { at: number, label: string }
  /** What the line measures */
  measure?: string
  format?: (value: number) => string
  /** A time per point, for the window */
  times?: string[]
}

export interface CrewMember extends SignalAgent {
  task: string
  state?: 'queued' | 'working' | 'done'
  /** How long it has been at it */
  time?: string
  /** Up to three lines for the window */
  details?: { label: string, value: string }[]
}
export interface CrewView { type: 'crew', lead: SignalAgent, agents: CrewMember[] }

/** `share` in percent; what is left over shows as free */
export interface BlocksView { type: 'blocks', parts: { label: string, share: number, color?: SignalColor }[], rest?: string }

export interface LimitsView { type: 'limits', limits: { label: string, used: number, max: number, format?: (value: number) => string }[] }

/** `slots` from 0 (fine) to 1 (everything failed), the oldest first */
export interface HealthView { type: 'health', agents: (SignalAgent & { slots: number[], value: string })[], times?: string[] }

export interface ColumnsView {
  type: 'columns'
  series: { label: string, color?: SignalColor }[]
  columns: { label: string, values: number[] }[]
  format?: (value: number) => string
}

/** Drawn by the stack's `view` slot */
export interface CustomView { type: 'custom' }

export type SignalView = LanesView | TrendView | CrewView | BlocksView | LimitsView | HealthView | ColumnsView | CustomView
export type FactIcon = 'time' | 'handoff' | 'alert' | 'agents' | 'tokens' | 'runs'

export interface AgentSignal {
  id: string
  /** What is happening, in two to four words */
  title: string
  /** The figure on the right, as it should read */
  value?: string
  view: SignalView
  /** Up to three, at the foot */
  facts?: { icon?: FactIcon, label: string }[]
  /** Whose signal it is */
  agent?: SignalAgent
  /** Shown instead of an agent */
  time?: string
  /** Iconify name; every view brings its own */
  icon?: string
  color?: SignalColor
}

export interface TipRow { label: string, value: string, color?: string, agent?: SignalAgent, strong?: boolean }
export interface Tip { x: number, width: number, title?: string, value?: string, rows: TipRow[] }

export const PALETTE: SignalColor[] = ['blue', 'purple', 'teal', 'pink', 'orange', 'amber', 'red', 'green']
export const tone = (color: SignalColor | undefined, i = 0) => `var(--aobc-${color ?? PALETTE[i % PALETTE.length]})`

/** Where a pointer is on a chart; after a touch it stays a moment */
export function usePoint() {
  const at = ref<{ x: number, y: number, width: number, target: EventTarget | null } | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined
  function set(e: PointerEvent) {
    clearTimeout(timer)
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
    // Layout pixels, also inside a scaled preview
    const width = (e.currentTarget as HTMLElement).offsetWidth
    const k = box.width ? width / box.width : 1
    at.value = { x: (e.clientX - box.left) * k, y: (e.clientY - box.top) * k, width, target: e.target }
    if (e.pointerType !== 'mouse') timer = setTimeout(() => (at.value = null), 2600)
  }
  const on = {
    pointermove: (e: PointerEvent) => e.pointerType === 'mouse' && set(e),
    pointerdown: set,
    pointerleave: (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      clearTimeout(timer)
      at.value = null
    },
  }
  onBeforeUnmount(() => clearTimeout(timer))
  return { at, on }
}
