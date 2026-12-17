export type AanRange = '7d' | '14d' | '30d' | 'custom'

export interface AanModel {
  id: string
  name: string
  /** Who makes it, shown after the name */
  maker: string
  /** Iconify name of its mark, e.g. "i-logos-claude-icon" */
  logo?: string
  /** Its line, legend swatch and bars */
  color: string
  runs: number
  tokens: number
  /** In dollars */
  cost: number
  /** Share of runs that succeeded, 0–1 */
  success: number
  /** Against the period before: runs and tokens as counts, success in points */
  change: { runs: number, tokens: number, success?: number }
  /** As shown, e.g. "2 mins ago" */
  lastUsed: string
  /** Tokens per day, oldest first; its length sets the chart's days */
  daily: number[]
}

export interface AanProject {
  name: string
  sub?: string
}

export const RANGES: { value: AanRange, label: string, days: number }[] = [
  { value: '7d', label: 'Last 7d', days: 7 },
  { value: '14d', label: 'Last 14d', days: 14 },
  { value: '30d', label: 'Last 30d', days: 30 },
  { value: 'custom', label: 'Custom', days: 21 },
]

export const PROJECTS: AanProject[] = [
  { name: 'Support Copilot', sub: '6 agents · Production' },
  { name: 'Research Desk', sub: '4 agents · Production' },
  { name: 'Sales Assistant', sub: '3 agents · Staging' },
]

// One week of the sample; longer periods repeat it with a steady wobble
const WEEK: Omit<AanModel, 'daily'>[] = [
  { id: 'sonnet', name: 'Sonnet 5.5', maker: 'Anthropic', logo: 'i-logos-claude-icon', color: '#0190fe', runs: 6240, tokens: 21.4e6, cost: 642, success: 0.962, change: { runs: 520, tokens: 1.9e6, success: 1.3 }, lastUsed: '2 mins ago' },
  { id: 'opus', name: 'Opus 5.5', maker: 'Anthropic', logo: 'i-logos-claude-icon', color: '#d97757', runs: 1880, tokens: 14.2e6, cost: 1080, success: 0.948, change: { runs: 210, tokens: 1.1e6, success: 1.3 }, lastUsed: '4 mins ago' },
  { id: 'gpt', name: 'GPT-6', maker: 'OpenAI', logo: 'i-simple-icons-openai', color: '#13b3a0', runs: 2310, tokens: 7.1e6, cost: 213, success: 0.931, change: { runs: -140, tokens: -0.4e6, success: 1.3 }, lastUsed: '13 mins ago' },
  { id: 'gemini', name: 'Gemini 3.8 Pro', maker: 'Google', logo: 'i-logos-google-gemini', color: '#a651f0', runs: 1420, tokens: 4.3e6, cost: 99, success: 0.917, change: { runs: 90, tokens: 0.3e6, success: 1.3 }, lastUsed: '21 mins ago' },
  { id: 'haiku', name: 'Haiku 5.5', maker: 'Anthropic', logo: 'i-logos-claude-icon', color: '#e8458b', runs: 410, tokens: 1e6, cost: 4.1, success: 0.985, change: { runs: 60, tokens: 0.1e6, success: 1.3 }, lastUsed: '1 hour ago' },
  { id: 'deepseek', name: 'DeepSeek V4', maker: 'DeepSeek', logo: 'i-logos-deepseek', color: '#4d6bfe', runs: 120, tokens: 0.3e6, cost: 0.9, success: 0.875, change: { runs: -30, tokens: -0.1e6, success: 1.3 }, lastUsed: 'Yesterday' },
]
// Tokens per day over the sample week, in thousands
const WEEK_DAILY = [
  [3873, 3844, 3606, 3519, 3048, 2930, 3030],
  [1434, 1607, 2231, 2844, 2662, 2544, 2115],
  [1126, 1376, 1415, 1693, 1682, 1360, 1170],
  [611, 497, 540, 453, 252, 398, 625],
  [152, 64, 35, 119, 84, 168, 168],
  [43, 20, 15, 11, 36, 20, 50],
]

/** The sample over a period: totals scale with its days */
export function sampleModels(range: AanRange): AanModel[] {
  const days = RANGES.find(r => r.value === range)?.days ?? 7
  const k = days / 7
  return WEEK.map((m, mi) => ({
    ...m,
    runs: Math.round(m.runs * k),
    tokens: m.tokens * k,
    cost: m.cost * k,
    change: { ...m.change, runs: Math.round(m.change.runs * k), tokens: m.change.tokens * k },
    daily: Array.from({ length: days }, (_, d) => {
      const base = WEEK_DAILY[mi]![d % 7]! * 1000
      return d < 7 ? base : Math.max(0, Math.round(base * (1 + 0.22 * Math.sin(d * 1.7 + mi * 2.3))))
    }),
  }))
}

const trim = (n: number) => String(+n.toFixed(1))

/** 12.4k, 48.3M, 1.2B */
export function compact(n: number) {
  const a = Math.abs(n)
  if (a >= 1e9) return `${trim(n / 1e9)}B`
  if (a >= 1e6) return `${trim(n / 1e6)}M`
  if (a >= 1e3) return `${trim(n / 1e3)}k`
  return String(Math.round(n))
}
export const signed = (n: number, f: (n: number) => string = compact) => `${n < 0 ? '−' : '+'}${f(Math.abs(n))}`
export function money(n: number) {
  if (n >= 1000) return `$${compact(n)}`
  return n < 10 ? `$${n.toFixed(2)}` : `$${Math.round(n)}`
}
export const pct = (n: number) => `${(n * 100).toFixed(1)}%`

/** Short day labels counting back from the last day, which reads "Today" */
export function dayLabels(days: number, today: Date) {
  const fmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
  return Array.from({ length: days }, (_, i) => {
    if (i === days - 1) return 'Today'
    const d = new Date(today)
    d.setDate(d.getDate() - (days - 1 - i))
    return fmt.format(d)
  })
}
