/** Line values are thousands of dollars */
export interface RevenueTrendChart {
  kind: 'trend'
  labels: string[]
  current: (number | null)[]
  previous: (number | null)[]
  /** Point whose tooltip shows while nobody points */
  mark?: number
}
export interface RevenueForecastChart {
  kind: 'forecast'
  labels: string[]
  actual: (number | null)[]
  forecast: (number | null)[]
  target?: number
}
/** Split values are dollars */
export interface RevenueSplitChart {
  kind: 'split'
  title: string
  previous?: number
  since?: string
  groups: { name: string, color?: string, parts: { name: string, value: number }[] }[]
}
export type RevenueChart = RevenueTrendChart | RevenueForecastChart | RevenueSplitChart

export interface RevenueKpi {
  label: string
  value: string
  change?: string
  /** Colors the change; by default a minus is bad news */
  good?: boolean
}

/** The part of a chart a question is about */
export interface ChartFocus {
  chart: RevenueChart
  /** First and last label of the stretch, or the bar's name twice */
  from: string
  to: string
  /** How it reads, e.g. "W32 – W34" */
  label: string
  /** e.g. "$284K · +18.3% on last year" */
  detail: string
}

export interface RevenueAnswer {
  role: 'assistant'
  text: string
  kpis?: RevenueKpi[]
  chart?: RevenueChart
  caption?: string
  sources?: string[]
  /** Questions offered under the answer */
  next?: string[]
}
export interface RevenueQuestion {
  role: 'user'
  text: string
  quote?: { label: string, detail: string }
}
export type ChatTurn = RevenueQuestion | RevenueAnswer

const WEEKS = Array.from({ length: 13 }, (_, i) => `W${27 + i}`)
const THIS_YEAR = [82, 86, 84, 89, 91, 94, 93, 97, 134, 104, 102, 106, 109]
const LAST_YEAR = [74, 75, 73, 77, 78, 79, 81, 80, 84, 86, 85, 88, 90]

export const sampleTrend: RevenueTrendChart = { kind: 'trend', labels: WEEKS, current: THIS_YEAR, previous: LAST_YEAR, mark: 8 }

export const sampleSplit: RevenueSplitChart = {
  kind: 'split',
  title: 'Q3 2026',
  previous: 1_050_000,
  since: 'Q2',
  groups: [
    { name: 'Europe', color: '#0190fe', parts: [{ name: 'Business', value: 318_000 }, { name: 'Pro', value: 196_000 }, { name: 'Starter', value: 99_000 }] },
    { name: 'North America', color: '#a855f7', parts: [{ name: 'Business', value: 236_000 }, { name: 'Pro', value: 128_000 }, { name: 'Starter', value: 57_000 }] },
    { name: 'Asia-Pacific', color: '#14b8a6', parts: [{ name: 'Pro', value: 74_000 }, { name: 'Business', value: 52_000 }, { name: 'Starter', value: 35_000 }] },
    { name: 'Latin America', color: '#e8b000', parts: [{ name: 'Pro', value: 21_000 }, { name: 'Starter', value: 14_000 }, { name: 'Business', value: 9_000 }] },
  ],
}

const sampleForecast: RevenueForecastChart = {
  kind: 'forecast',
  labels: [...WEEKS, ...Array.from({ length: 13 }, (_, i) => `W${40 + i}`)],
  actual: [...THIS_YEAR, ...Array.from({ length: 13 }, () => null)],
  forecast: [...Array.from({ length: 12 }, () => null), 104, 106, 108, 109, 112, 114, 113, 116, 119, 121, 128, 133, 126, 118],
  target: 115,
}

export const sampleTurns: ChatTurn[] = [
  { role: 'user', text: 'How did revenue develop last quarter?' },
  {
    role: 'assistant',
    text: 'Q3 closed at $1.24M – 18% more than a year ago. Growth was steady through August and jumped in the back-to-school week, then settled about 12% higher than before.',
    kpis: [
      { label: 'Revenue', value: '$1.24M', change: '+18.2% vs. last year' },
      { label: 'New MRR', value: '$86K', change: '+9.4% vs. last year' },
      { label: 'Churn', value: '2.1%', change: '−0.6% vs. last year', good: true },
    ],
    chart: sampleTrend,
    caption: 'Weekly revenue · Q3 2026 against Q3 2025 · back to school in W35',
    sources: ['Stripe', 'HubSpot'],
    next: ['Split it by region', 'Forecast Q4', 'Why did week 35 jump?'],
  },
]

export const startQuestions = ['How did revenue develop last quarter?', 'Split it by region', 'Forecast Q4']

const money = (k: number) => (k >= 1000 ? `$${+(k / 1000).toFixed(2)}M` : `$${Math.round(k)}K`)
const sum = (xs: (number | null)[]) => xs.reduce<number>((a, v) => a + (typeof v === 'number' ? v : 0), 0)
const pct = (a: number, b: number) => (b ? ((a - b) / b) * 100 : 0)
const signed = (n: number, digits = 1) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(digits)}%`

/** How a picked stretch or bar reads, from the chart's own numbers */
export function describePick(chart: RevenueChart, from: number, to: number): Omit<ChartFocus, 'chart'> {
  if (chart.kind === 'split') {
    const g = chart.groups[from]!
    const total = sum(chart.groups.flatMap(x => x.parts.map(p => p.value)))
    const value = sum(g.parts.map(p => p.value))
    return { from: g.name, to: g.name, label: g.name, detail: `$${Math.round(value / 1000)}k · ${Math.round((value / total) * 100)}% of ${chart.title}` }
  }
  const [a, b] = [Math.min(from, to), Math.max(from, to)]
  const label = a === b ? chart.labels[a]! : `${chart.labels[a]} – ${chart.labels[b]}`
  if (chart.kind === 'trend') {
    const now = sum(chart.current.slice(a, b + 1))
    const then = sum(chart.previous.slice(a, b + 1))
    return { from: chart.labels[a]!, to: chart.labels[b]!, label, detail: `${money(now)} · ${signed(pct(now, then))} on last year` }
  }
  const actual = sum(chart.actual.slice(a, b + 1))
  const fc = sum(chart.forecast.slice(a, b + 1).map((v, i) => (chart.actual[a + i] == null ? v : null)))
  return { from: chart.labels[a]!, to: chart.labels[b]!, label, detail: fc ? `${money(actual + fc)} · ${actual ? 'partly ' : ''}forecast` : `${money(actual)} · actual` }
}

/** Answers for the questions the sample offers, and for picked parts of its charts */
export function sampleAnswer(question: string, focus?: ChartFocus): RevenueAnswer {
  if (focus && focus.chart.kind === 'split') {
    const g = focus.chart.groups.find(x => x.name === focus.from)!
    const parts = [...g.parts].sort((x, y) => y.value - x.value)
    return {
      role: 'assistant',
      text: `${g.name} brought in ${focus.detail.split(' · ')[0]} in ${focus.chart.title} – ${focus.detail.split(' · ')[1]}. ${parts[0]!.name} is the largest part, at $${Math.round(parts[0]!.value / 1000)}k.`,
      kpis: parts.map(p => ({ label: p.name, value: `$${Math.round(p.value / 1000)}K` })),
      sources: ['Stripe'],
      next: ['Forecast Q4'],
    }
  }
  if (focus && focus.chart.kind === 'trend') {
    const c = focus.chart
    const [i, j] = [c.labels.indexOf(focus.from), c.labels.indexOf(focus.to)]
    const now = sum(c.current.slice(i, j + 1))
    const then = sum(c.previous.slice(i, j + 1))
    const peak = focus.from <= 'W35' && focus.to >= 'W35'
    return {
      role: 'assistant',
      text: `${focus.label} made ${money(now)} – ${signed(pct(now, then))} on the same weeks last year. ${peak ? 'Most of it is the back-to-school week, when annual Pro plans renewed early.' : 'Growth here is steady – no single week stands out.'}`,
      kpis: [
        { label: 'This year', value: money(now) },
        { label: 'Last year', value: money(then) },
        { label: 'Change', value: signed(pct(now, then)) },
      ],
      chart: i < j ? { kind: 'trend', labels: c.labels.slice(i, j + 1), current: c.current.slice(i, j + 1), previous: c.previous.slice(i, j + 1) } : undefined,
      caption: `Weekly revenue · ${focus.label}`,
      sources: ['Stripe'],
      next: ['Split it by region', 'Forecast Q4'],
    }
  }
  if (focus && focus.chart.kind === 'forecast') {
    const [amount, change] = focus.detail.split(' · ')
    return {
      role: 'assistant',
      text: `${focus.label} comes to ${amount} (${change}).`,
      sources: ['Stripe'],
      next: ['Split it by region'],
    }
  }
  const q = question.toLowerCase()
  if (q.includes('region')) {
    return {
      role: 'assistant',
      text: 'Europe still brings in half, but North America grew fastest – up 31% on last quarter. Asia-Pacific is small and flat.',
      chart: sampleSplit,
      sources: ['Stripe'],
      next: ['Forecast Q4', 'Which plans grew in North America?'],
    }
  }
  if (q.includes('forecast')) {
    return {
      role: 'assistant',
      text: 'Q4 should land around $1.52M – 7% above target, with the usual December peak. The forecast assumes churn stays near 2%.',
      kpis: [
        { label: 'Forecast', value: '$1.52M', change: '+22.6% on Q3' },
        { label: 'Target', value: '$1.42M' },
        { label: 'Confidence', value: '±6%' },
      ],
      chart: sampleForecast,
      caption: 'Weekly revenue · Q3 actual and Q4 forecast · dashed: forecast',
      sources: ['Stripe', 'HubSpot'],
      next: ['Split it by region'],
    }
  }
  if (q.includes('35')) {
    return {
      role: 'assistant',
      text: 'Week 35 was back to school: 41 schools renewed their annual Pro plans early, which added $38K on top of a normal week.',
      kpis: [
        { label: 'W35 revenue', value: '$134K', change: '+59.5% vs. last year' },
        { label: 'Renewals', value: '41', change: '+28 vs. a normal week' },
        { label: 'Average deal', value: '$927' },
      ],
      sources: ['Stripe', 'HubSpot'],
      next: ['Split it by region', 'Forecast Q4'],
    }
  }
  if (q.includes('north america') || q.includes('plans')) {
    return {
      role: 'assistant',
      text: 'Business led the way in North America – up 38% on last quarter – while Pro grew 24% and Starter stayed flat.',
      kpis: [
        { label: 'Business', value: '$236K', change: '+38% on Q2' },
        { label: 'Pro', value: '$128K', change: '+24% on Q2' },
        { label: 'Starter', value: '$57K', change: '+1% on Q2' },
      ],
      sources: ['Stripe'],
      next: ['Forecast Q4'],
    }
  }
  if (q.includes('revenue') || q.includes('quarter')) return { ...(sampleTurns[1] as RevenueAnswer) }
  return {
    role: 'assistant',
    text: 'This sample only knows Q3 revenue – try one of the questions below, or drag across a chart to ask about part of it.',
    next: ['Split it by region', 'Forecast Q4'],
  }
}
