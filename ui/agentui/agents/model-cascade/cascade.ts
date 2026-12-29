export type CascadeTone = 'blue' | 'purple' | 'pink' | 'teal' | 'orange' | 'green'
export const TONES: CascadeTone[] = ['blue', 'purple', 'pink', 'teal', 'orange', 'green']

export interface CascadeTier {
  id: string
  name: string
  /** What it does here */
  subtitle?: string
  /** A model gets a pixel mark from its id, a person the full mark – "model" by default */
  kind?: 'model' | 'person'
  /** Picked in the order of the tones when left out */
  tone?: CascadeTone
  /** How long one request takes */
  latencyMs?: number
  /** What 1,000 requests cost, in dollars; a person's is shown per request */
  costPer1k?: number
  /** Iconify name instead of the mark; the `logo` slot overrides it */
  logo?: string
}

export interface CascadeItem {
  id: string
  /** The tier that settled it – every tier before it saw it too */
  tier: string
  title?: string
  text?: string
  /** Where it came from; `logo` is an Iconify name, the `source` slot overrides it */
  source?: { name: string, logo?: string }
  /** The answer it got */
  output?: { name: string, value: string }
}

const trim = (n: number, digits: number) => n.toFixed(digits).replace(/\.0+$/, '')

export function formatTime(ms: number) {
  if (ms < 10) return `${trim(ms, 1)} ms`
  if (ms < 1000) return `${Math.round(ms)} ms`
  if (ms < 60_000) return `${trim(ms / 1000, 1)} s`
  if (ms < 3_600_000) return `${trim(ms / 60_000, 1)} min`
  return `${trim(ms / 3_600_000, 1)} h`
}

export function formatMoney(n: number) {
  if (n >= 1000) return `$${Math.round(n).toLocaleString('en-US')}`
  if (n > 0 && n < 0.01) return `$${n.toFixed(4).replace(/0+$/, '')}`
  return `$${n.toFixed(2)}`
}

/** Requests, cost and time of the shown items against sending all of them to the baseline */
export function sumUp(items: CascadeItem[], tiers: CascadeTier[], baselineId?: string) {
  const at = new Map(tiers.map((t, i) => [t.id, i]))
  const counts = tiers.map(() => 0)
  const times: number[] = []
  let cost = 0
  let people = 0
  for (const item of items) {
    const i = at.get(item.tier)
    if (i === undefined) continue
    counts[i]!++
    let time = 0
    let person = false
    for (const t of tiers.slice(0, i + 1)) {
      time += t.latencyMs ?? 0
      // What a person costs is on the tier; the sum compares models with a model
      if (t.kind === 'person') person = true
      else cost += (t.costPer1k ?? 0) / 1000
    }
    if (person) people++
    times.push(time)
  }
  const n = times.length
  times.sort((a, b) => a - b)
  const median = n ? (times[Math.floor((n - 1) / 2)]! + times[Math.ceil((n - 1) / 2)]!) / 2 : 0
  const models = tiers.filter(t => t.kind !== 'person')
  const baseline = tiers.find(t => t.id === baselineId) ?? models.at(-1)
  const per1k = n ? (cost / n) * 1000 : 0
  const against = baseline?.costPer1k ?? 0
  return {
    n,
    counts,
    per1k,
    median,
    baseline,
    saved: n && against ? 1 - per1k / against : null,
    alone: n ? 1 - people / n : 1,
  }
}
