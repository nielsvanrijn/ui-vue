// Shared by the AI Chat analyst screens (Revenue Analyst, Spend Planner)
import type { UsageFormat } from '../../data-display/model-usage/ModelUsage.vue'

/** Line values are thousands of dollars */
export interface TrendLine {
  kind: 'trend'
  labels: string[]
  current: (number | null)[]
  previous: (number | null)[]
  /** Point whose tooltip shows while nobody points */
  mark?: number
  /** Legend names – "This year" and "Last year" by default */
  names?: [string, string]
}
export interface ForecastLine {
  kind: 'forecast'
  labels: string[]
  actual: (number | null)[]
  forecast: (number | null)[]
  target?: number
}
/** Split values are dollars */
export interface SplitBars {
  kind: 'split'
  title: string
  previous?: number
  since?: string
  groups: { name: string, color?: string, logo?: string, logoColor?: string, parts: { name: string, value: number }[] }[]
  /** Number formats for the bars, axis, total and card */
  format?: UsageFormat
}
export type AnalystChartData = TrendLine | ForecastLine | SplitBars
/** A chart kind of the screen's own, rendered through AnalystChat's `chart` slot */
export interface CustomChart { kind: string }

export interface AnalystKpi {
  label: string
  value: string
  change?: string
  /** A faint line in place of a change, e.g. "a month" */
  note?: string
  /** Colors the change; by default a minus is bad news */
  good?: boolean
  /** A rise is bad news, e.g. for costs */
  goodWhenDown?: boolean
}

/** The part of a chart a question is about */
export interface ChartFocus {
  chart: AnalystChartData | CustomChart
  /** First and last label of the stretch, or the bar's name twice */
  from: string
  to: string
  /** How it reads, e.g. "W32 – W34" */
  label: string
  /** e.g. "$284K · +18.3% on last year" */
  detail: string
}

export interface AnalystAnswer<X extends CustomChart = never> {
  role: 'assistant'
  text: string
  kpis?: AnalystKpi[]
  chart?: AnalystChartData | X
  caption?: string
  sources?: string[]
  /** Questions offered under the answer */
  next?: string[]
}
export interface AnalystQuestion {
  role: 'user'
  text: string
  quote?: { label: string, detail: string }
}
export type AnalystTurn<X extends CustomChart = never> = AnalystQuestion | AnalystAnswer<X>

export type DescribePick = (chart: AnalystChartData, from: number, to: number) => Omit<ChartFocus, 'chart'>

export const isBuiltIn = (c: { kind: string }): c is AnalystChartData => c.kind === 'trend' || c.kind === 'forecast' || c.kind === 'split'

/** $134K, $37.3K */
export const kfmt = (n: number) => `$${n >= 100 || Number.isInteger(n) ? Math.round(n) : +n.toFixed(1)}K`

export function kpiTone(k: AnalystKpi) {
  const down = /^[-−]/.test(k.change ?? '')
  return (k.good ?? (k.goodWhenDown ? down : !down)) ? 'good' : 'bad'
}
