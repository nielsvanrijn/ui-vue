import type { UsageFormat } from '../../data-display/model-usage/ModelUsage.vue'
import type { AnalystAnswer, AnalystChartData, AnalystTurn, ChartFocus, SplitBars, TrendLine } from '../ai-chat-revenue/analyst'

export interface PlanLever {
  id: string
  label: string
  detail: string
  /** A slider from 0 to max %, or a switch that is on (1) or off (0) */
  kind: 'range' | 'switch'
  /** What it touches a month, in dollars */
  base: number
  /** The share of base it saves at full */
  save: number
  /** Highest slider value in % – 100 by default */
  max?: number
  value: number
}
/** The totals, the levers and the six-month forecast that follows them */
export interface PlanChart {
  kind: 'plan'
  /** Spend this month, in dollars */
  now: number
  months: string[]
  /** Monthly growth on today's path, e.g. 0.06 */
  growth: number
  levers: PlanLever[]
}
export type SpendAnswer = AnalystAnswer<PlanChart>
export type SpendTurn = AnalystTurn<PlanChart>

/** $48.2K, $3.10, $357K */
export function usd(n: number) {
  const a = Math.abs(n)
  if (a >= 100_000) return `$${Math.round(a / 1000)}K`
  if (a >= 1000) return `$${+(a / 1000).toFixed(1)}K`
  return `$${a.toFixed(a < 10 ? 2 : 0)}`
}

export const leverSaves = (l: PlanLever, value = l.value) => l.base * l.save * (l.kind === 'range' ? value / 100 : value ? 1 : 0)

/** The lever values as moved on screen, per plan, so Download exports what is shown */
export const movedLevers = new WeakMap<PlanChart, Record<string, number>>()

/** What the plan comes to for the lever values given */
export function planTotals(plan: PlanChart, values: Record<string, number>) {
  const saves = plan.levers.map(l => leverSaves(l, values[l.id] ?? l.value))
  const saved = saves.reduce((a, b) => a + b, 0)
  const withPlan = plan.now - saved
  const path = plan.months.map((_, k) => plan.now * (1 + plan.growth) ** (k + 1))
  const planned = path.map(v => v * (withPlan / plan.now))
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
  return { saves, saved, withPlan, path, planned, pathSum: sum(path), plannedSum: sum(planned) }
}

const WEEKS = Array.from({ length: 13 }, (_, i) => `W${36 + i}`)

// "$48,200" in the header and card, "$37k" on the bars
const SPLIT_FORMAT: UsageFormat = {
  exact: n => `$${Math.round(n).toLocaleString('en-US')}`,
  short: n => (n >= 1000 ? `$${Math.round(n / 1000)}k` : `$${Math.round(n)}`),
}

export const sampleSplit: SplitBars = {
  kind: 'split',
  format: SPLIT_FORMAT,
  title: 'November',
  previous: 39_500,
  since: 'October',
  groups: [
    { name: 'Anthropic', color: '#d97757', logo: 'i-logos-claude-icon', parts: [{ name: 'Opus 5.5', value: 25_600 }, { name: 'Sonnet 5', value: 10_900 }, { name: 'Haiku 4.5', value: 800 }] },
    { name: 'OpenAI', color: '#14b8a6', logo: 'i-simple-icons-openai', parts: [{ name: 'GPT-6', value: 6_200 }, { name: 'GPT-6 mini', value: 800 }] },
    { name: 'Google', color: '#0190fe', logo: 'i-simple-icons-googlegemini', logoColor: '#3b82f6', parts: [{ name: 'Gemini 3 Pro', value: 3_400 }, { name: 'Gemini 3 Flash', value: 500 }] },
  ],
}

const sampleTrend: TrendLine = {
  kind: 'trend',
  labels: WEEKS,
  current: [7.1, 7.3, 7.6, 7.4, 7.9, 8.2, 8.4, 8.3, 8.9, 10.6, 11.2, 11.6, 12.1],
  previous: WEEKS.map(() => 10),
  names: ['Spend', 'Budget'],
}

const teamSplit: SplitBars = {
  kind: 'split',
  format: SPLIT_FORMAT,
  title: 'November',
  previous: 39_500,
  since: 'October',
  groups: [
    { name: 'Support', color: '#d97757', parts: [{ name: 'Opus 5.5', value: 14_800 }, { name: 'Haiku 4.5', value: 2_900 }, { name: 'GPT-6', value: 1_100 }] },
    { name: 'Engineering', color: '#0190fe', parts: [{ name: 'Opus 5.5', value: 9_200 }, { name: 'Sonnet 5', value: 6_400 }, { name: 'Gemini 3 Pro', value: 1_300 }] },
    { name: 'Sales', color: '#a855f7', parts: [{ name: 'GPT-6', value: 4_600 }, { name: 'Sonnet 5', value: 2_700 }] },
    { name: 'Marketing', color: '#e8b000', parts: [{ name: 'Sonnet 5', value: 3_100 }, { name: 'Gemini 3 Flash', value: 2_100 }] },
  ],
}

export const samplePlan: PlanChart = {
  kind: 'plan',
  now: 48_200,
  months: ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May'],
  growth: 0.0605,
  levers: [
    { id: 'route', label: 'Route routine work to Haiku', detail: 'Summaries, tagging and checks don\'t need Opus', kind: 'range', base: 25_500, save: 0.6, value: 40 },
    { id: 'cache', label: 'Cache shared prompts', detail: 'System prompts and tool docs go out with every run', kind: 'range', base: 21_600, save: 0.5, max: 80, value: 30 },
    { id: 'batch', label: 'Run overnight evals as a batch', detail: 'Half the price when results can wait until morning', kind: 'switch', base: 7_480, save: 0.5, value: 1 },
  ],
}

export const startQuestions = ['Where does our AI spend go?', 'Where can we save?', 'Show the trend', 'Which team spends most?']

const firstAnswer: SpendAnswer = {
  role: 'assistant',
  text: 'You spent $48.2K on AI this month – 22% more than in October. Opus 5.5 is more than half of it, mostly long agent runs; GPT-6 and Gemini are small and steady.',
  kpis: [
    { label: 'Spend this month', value: '$48.2K', change: '+22.0% vs. October', goodWhenDown: true },
    { label: 'Per active user', value: '$3.10', change: '+4.2% vs. October', goodWhenDown: true },
    { label: 'Runs', value: '18.4K', change: '+31.5% vs. October' },
  ],
  chart: sampleSplit,
  sources: ['Usage API', 'Billing'],
  next: ['Where can we save?', 'Show the trend', 'Which team spends most?'],
}

export const sampleTurns: SpendTurn[] = [
  { role: 'user', text: 'Where does our AI spend go?' },
  firstAnswer,
]

const sum = (xs: (number | null)[]) => xs.reduce<number>((a, v) => a + (v ?? 0), 0)

/** How a picked stretch or bar reads */
export function describeSpend(chart: AnalystChartData, from: number, to: number): Omit<ChartFocus, 'chart'> {
  if (chart.kind === 'split') {
    const g = chart.groups[from]!
    const total = sum(chart.groups.flatMap(x => x.parts.map(p => p.value)))
    const value = sum(g.parts.map(p => p.value))
    return { from: g.name, to: g.name, label: g.name, detail: `${usd(value)} · ${Math.round((value / total) * 100)}% of ${chart.title}` }
  }
  const [a, b] = [Math.min(from, to), Math.max(from, to)]
  const label = a === b ? chart.labels[a]! : `${chart.labels[a]} – ${chart.labels[b]}`
  const now = sum((chart.kind === 'trend' ? chart.current : chart.actual).slice(a, b + 1)) * 1000
  const ref = sum((chart.kind === 'trend' ? chart.previous : chart.forecast).slice(a, b + 1)) * 1000
  const diff = ref ? ((now - ref) / ref) * 100 : 0
  return { from: chart.labels[a]!, to: chart.labels[b]!, label, detail: `${usd(now)} · ${diff >= 0 ? '+' : '−'}${Math.abs(diff).toFixed(1)}% on budget` }
}

/** Answers for the questions the sample offers, and for picked parts of its charts */
export function sampleAnswer(question: string, focus?: ChartFocus): SpendAnswer {
  if (focus?.chart.kind === 'split') {
    const g = (focus.chart as SplitBars).groups.find(x => x.name === focus.from)!
    const parts = [...g.parts].sort((x, y) => y.value - x.value)
    return {
      role: 'assistant',
      text: `${g.name} comes to ${focus.detail.split(' · ')[0]} this month – ${focus.detail.split(' · ')[1]}. ${parts[0]!.name} is the largest part, at ${usd(parts[0]!.value)}.`,
      kpis: parts.slice(0, 3).map(p => ({ label: p.name, value: usd(p.value) })),
      sources: ['Usage API'],
      next: ['Where can we save?'],
    }
  }
  if (focus?.chart.kind === 'trend') {
    const late = WEEKS.indexOf(focus.to) >= 9
    return {
      role: 'assistant',
      text: `${focus.label} came to ${focus.detail.split(' · ')[0]} – ${focus.detail.split(' · ')[1]}. ${late ? 'Most of the rise is the support agent, which went live in W45 and runs on Opus.' : 'That is steady growth, in line with the number of runs.'}`,
      sources: ['Usage API'],
      next: ['Where can we save?'],
    }
  }
  if (focus?.chart.kind === 'plan') {
    return {
      role: 'assistant',
      text: 'Here is the plan as rules, one per change. They take effect on Monday, and you can undo each one in Settings – I will check the savings with you in a month.',
      kpis: [
        { label: 'Rules', value: focus.detail.split(' · ')[1]!.split(' ')[0]!, note: 'start Monday' },
        { label: 'Saves', value: focus.detail.split(' · ')[0]!.replace(/^[-−]/, ''), note: 'a month' },
        { label: 'Review', value: 'Jan 15', note: 'first check-in' },
      ],
      sources: ['Usage API'],
      next: ['Show the trend', 'Which team spends most?'],
    }
  }
  const q = question.toLowerCase()
  if (q.includes('save') || q.includes('plan') || q.includes('cut')) {
    return {
      role: 'assistant',
      text: 'Three changes would cut about a quarter of it without slowing anything down. Move the levers to see what each one saves – the forecast follows.',
      chart: { ...samplePlan, levers: samplePlan.levers.map(l => ({ ...l })) },
      sources: ['Usage API'],
      next: ['Show the trend', 'Which team spends most?'],
    }
  }
  if (q.includes('trend') || q.includes('week') || q.includes('grow')) {
    return {
      role: 'assistant',
      text: 'Spend rose a little every week until W45, then jumped when the support agent went live – it has been over budget for four weeks now.',
      kpis: [
        { label: 'This week', value: '$12.1K', change: '+21% on budget', goodWhenDown: true },
        { label: 'Weekly growth', value: '4.3%', change: '+1.8 pts vs. October', goodWhenDown: true },
        { label: 'Weeks over budget', value: '4' },
      ],
      chart: sampleTrend,
      caption: 'Weekly AI spend · the last 13 weeks against the budget',
      sources: ['Usage API', 'Billing'],
      next: ['Where can we save?', 'Which team spends most?'],
    }
  }
  if (q.includes('team')) {
    return {
      role: 'assistant',
      text: 'Support spends the most – its agent answers every ticket with Opus. Engineering is close behind, mostly code review; Sales and Marketing are small.',
      chart: teamSplit,
      sources: ['Usage API'],
      next: ['Where can we save?', 'Show the trend'],
    }
  }
  if (q.includes('spend') || q.includes('where') || q.includes('cost')) return { ...firstAnswer }
  return {
    role: 'assistant',
    text: 'This sample only knows November\'s AI spend – try one of the questions below, or click a bar to ask about it.',
    next: ['Where can we save?', 'Show the trend'],
  }
}
