export type PipeKind = 'extract' | 'check' | 'infer' | 'route' | (string & {})

export interface PipeStep {
  id: string
  label: string
  /** Picks the icon and the line under the name; your own kinds fall back to a generic step */
  kind: PipeKind
  /** The one question this step answers */
  ask?: string
  /** Iconify name, overrides the kind's icon */
  icon?: string
}

export interface PipeResult {
  value: string
  /** Confidence 0–1, shown as a small chip */
  score?: number
  /** Short form of the value that travels on the line; defaults to value */
  wire?: string
  /** Fields the step could not find; the value then shows as an empty answer */
  missing?: string[]
  /** Overrides the step's question for this run */
  ask?: string
  /** Milliseconds */
  ms: number
  /** Dollars */
  cost: number
}

/** A logo: an Iconify icon, optionally tinted, with an optional plate behind its middle */
export interface PipeLogo {
  icon: string
  color?: string
  /** Fills the cut-outs of a single-colour logo, e.g. white behind a brand mark */
  plate?: string
}

export interface PipePerson {
  name: string
  initials?: string
  color?: string
}

export interface PipeAction {
  label: string
  status: string
  /** Colour of the status: success (default) or warning when a person still has to act */
  tone?: 'success' | 'warning'
  via?: string
  logo?: PipeLogo
  person?: PipePerson
}

export interface PipeRun {
  id: string
  title: string
  text?: string
  source?: { name: string, logo?: PipeLogo }
  /** Per step id; leave a step out when the run didn't need it */
  results: Record<string, PipeResult | undefined>
  action: PipeAction
}

export const KINDS: Record<string, { icon: string, sub: string, iconClass?: string }> = {
  extract: { icon: 'i-lucide-zoom-in', sub: 'Extraction' },
  check: { icon: 'i-lucide-circle-check', sub: 'Fact check' },
  infer: { icon: 'i-lucide-share-2', sub: 'Inference', iconClass: '-scale-x-100' },
  route: { icon: 'i-lucide-split', sub: 'Decision', iconClass: 'rotate-90' },
}

export function formatMs(ms: number) {
  if (ms < 1000) return `${ms.toFixed(2)} ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`
  return `${(ms / 60_000).toFixed(1)} min`
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export function formatCost(cost: number) {
  if (cost === 0) return '$0'
  if (cost < 0.01) return `$${cost.toFixed(5)}`
  return usd.format(cost)
}
