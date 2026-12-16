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
  /** Fields the step could not find */
  missing?: string[]
  /** Overrides the step's question for this run */
  ask?: string
  /** Milliseconds */
  ms: number
  /** Dollars */
  cost: number
}

/** A logo: an Iconify icon on a tile in the brand colour */
export interface PipeLogo {
  icon: string
  color?: string
}

export interface PipePerson {
  name: string
  initials?: string
  color?: string
}

export interface PipeAction {
  label: string
  status: string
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

export const KINDS: Record<string, { icon: string, sub: string }> = {
  extract: { icon: 'i-lucide-zoom-in', sub: 'Extraction' },
  check: { icon: 'i-lucide-circle-check', sub: 'Fact check' },
  infer: { icon: 'i-lucide-share-2', sub: 'Inference' },
  route: { icon: 'i-lucide-split', sub: 'Decision' },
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
