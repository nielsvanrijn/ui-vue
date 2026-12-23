export type ScheduleTone = 'orange' | 'purple' | 'teal' | 'blue' | 'gray'
export type RunOutcome = 'done' | 'needs' | 'failed'

export interface ScheduleRun {
  /** When it ran, epoch ms */
  at: number
  outcome: RunOutcome
  summary: string
  /** What that run cost, in euro */
  cost?: number
}

export interface AgentSchedule {
  id: string
  name: string
  project?: string
  /** A palette name or any CSS colour */
  tone?: ScheduleTone | string
  /** What it does, as you asked for it */
  prompt?: string
  /** Its rhythm in words */
  cadence: string
  /** Past and coming run times, epoch ms */
  runs: number[]
  /** How long a run takes, ms */
  duration?: number
  paused?: boolean
  /** How the last runs ended, newest first */
  history?: ScheduleRun[]
  /** What a run costs on average, in euro */
  cost?: number
}

export interface ScheduleLabels {
  schedules: string
  aroundNow: string
  activity: string
  actions: string
  runningNow: string
  next: string
  pause: string
  resume: string
  runNow: string
  skip: string
  restore: string
  paused: string
  perRun: string
  whatItDoes: string
  nextRuns: string
  lastRuns: string
  done: string
  needs: string
  failed: string
}

export const DEFAULT_LABELS: ScheduleLabels = {
  schedules: 'Schedules',
  aroundNow: 'Around now',
  activity: 'Agent activity',
  actions: 'actions / 10 min',
  runningNow: 'Running now',
  next: 'Next',
  pause: 'Pause',
  resume: 'Resume',
  runNow: 'Run now',
  skip: 'Skip',
  restore: 'Restore',
  paused: 'Paused',
  perRun: 'per run',
  whatItDoes: 'What it does',
  nextRuns: 'Next runs',
  lastRuns: 'Last runs',
  done: 'Done',
  needs: 'Needs you',
  failed: 'Failed',
}

export const MIN = 60_000
export const HOUR = 60 * MIN
export const DAY = 24 * HOUR

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const pad = (n: number) => String(n).padStart(2, '0')
/** "19:21" */
export const clock = (t: number) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }

/** "Today 19:21", "Tomorrow 07:45", "Fri 16:00", "Jan 1 09:00" */
export function when(t: number, now: number) {
  const days = Math.round((startOfDay(t) - startOfDay(now)) / DAY)
  const d = new Date(t)
  const day = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days === -1 ? 'Yesterday' : days > 1 && days < 7 ? DAYS[d.getDay()] : `${MONTHS[d.getMonth()]} ${d.getDate()}`
  return `${day} ${clock(t)}`
}

/** "Dec 10 19:21" */
export const dateTime = (t: number) => { const d = new Date(t); return `${MONTHS[d.getMonth()]} ${d.getDate()} ${clock(t)}` }

/** "in a moment", "in 38 min", "in 12 h", "in 7 days" */
export function until(ms: number) {
  if (ms < 2 * MIN) return 'in a moment'
  if (ms < HOUR) return `in ${Math.round(ms / MIN)} min`
  if (ms < 36 * HOUR) return `in ${Math.round(ms / HOUR)} h`
  return `in ${Math.round(ms / DAY)} days`
}

/** €3.10, €1.3K */
export function euro(n: number) {
  if (n >= 1000) return `€${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}K`
  return `€${n.toFixed(2)}`
}

/** Times of day around now, every `step` ms from `first` in local time, filtered by weekday */
function daily(now: number, hour: number, minute: number, keep: (d: Date) => boolean = () => true) {
  const out: number[] = []
  for (let i = -3; i <= 9; i++) {
    const d = new Date(startOfDay(now) + i * DAY)
    d.setHours(hour, minute, 0, 0)
    if (keep(d)) out.push(d.getTime())
  }
  return out
}

/** The sample, timed against now: the competitor scan starts a few seconds after load and runs for 9 s */
export function sampleSchedules(now: number): AgentSchedule[] {
  const scan = Math.ceil((now + 6_000) / 1000) * 1000
  const weekday = (d: Date) => d.getDay() > 0 && d.getDay() < 6
  const triage: number[] = []
  for (let i = -1; i <= 1; i++) {
    for (let h = 8; h <= 20; h += 2) {
      const d = new Date(startOfDay(now) + i * DAY)
      d.setHours(h, 0, 0, 0)
      triage.push(d.getTime())
    }
  }
  const firsts: number[] = []
  for (let i = -2; i <= 2; i++) {
    const d = new Date(now)
    d.setMonth(d.getMonth() + i, 1)
    d.setHours(9, 0, 0, 0)
    firsts.push(d.getTime())
  }
  const fridays = daily(now, 16, 0, d => d.getDay() === 5)
  const lastBefore = (runs: number[]) => [...runs].reverse().find(r => r < now) ?? now - DAY

  return [
    {
      id: 'scan',
      name: 'Competitor scan',
      project: 'Northwind',
      tone: 'orange',
      cadence: `Every ${WEEKDAYS[new Date(scan).getDay()]} at ${clock(scan)}`,
      prompt: 'Check the nine makers\' sites and shops for new prices, models and campaigns – and tell me what changed since last week.',
      runs: [scan - 21 * DAY, scan - 14 * DAY, scan - 7 * DAY, scan, scan + 7 * DAY],
      duration: 9_000,
      cost: 3.1,
      history: [
        { at: scan - 7 * DAY, outcome: 'done', summary: '2 makers cut prices, 1 new model', cost: 3.42 },
        { at: scan - 14 * DAY, outcome: 'done', summary: 'Nothing changed', cost: 2.8 },
        { at: scan - 21 * DAY, outcome: 'failed', summary: 'Three shops blocked the browser', cost: 1.2 },
      ],
    },
    {
      id: 'triage',
      name: 'Inbox triage',
      project: 'Platform',
      tone: 'purple',
      cadence: 'Every 2 hours, 8:00 – 20:00',
      prompt: 'Sort what came in since the last run: answer what you can, label the rest and put anything urgent at the top of my Inbox.',
      runs: triage,
      duration: 2 * MIN,
      cost: 0.18,
      history: [
        { at: lastBefore(triage), outcome: 'done', summary: '14 mails sorted, 3 answered', cost: 0.21 },
        { at: lastBefore(triage) - 2 * HOUR, outcome: 'done', summary: '9 mails sorted, 1 for you', cost: 0.16 },
      ],
    },
    {
      id: 'numbers',
      name: 'Northwind numbers',
      project: 'Northwind',
      tone: 'orange',
      cadence: 'Every weekday at 7:45',
      prompt: 'Pull yesterday\'s orders, returns and ad spend for Northwind and put the three numbers that moved most in a short note.',
      runs: daily(now, 7, 45, weekday),
      duration: 3 * MIN,
      cost: 0.42,
      history: [
        { at: lastBefore(daily(now, 7, 45, weekday)), outcome: 'done', summary: 'Returns up 12% on Monday', cost: 0.44 },
      ],
    },
    {
      id: 'weekly',
      name: 'Weekly update',
      project: 'Northwind',
      tone: 'orange',
      cadence: 'Every Friday at 16:00',
      prompt: 'Write the weekly update for the Northwind team from this week\'s tasks and numbers, and ask me before it goes out.',
      runs: fridays,
      duration: 5 * MIN,
      cost: 0.55,
      history: [
        { at: lastBefore(fridays), outcome: 'needs', summary: 'Draft ready – waiting for your go', cost: 0.55 },
        { at: lastBefore(fridays) - 7 * DAY, outcome: 'done', summary: 'Sent to 12 people', cost: 0.51 },
      ],
    },
    {
      id: 'standup',
      name: 'Standup notes',
      project: 'Platform',
      tone: 'purple',
      cadence: 'Every weekday at 16:30',
      prompt: 'Collect what moved on the Platform board today and post a five-line summary in #platform.',
      runs: daily(now, 16, 30, weekday),
      duration: 2 * MIN,
      cost: 0.26,
      history: [
        { at: lastBefore(daily(now, 16, 30, weekday)), outcome: 'done', summary: 'Posted in #platform', cost: 0.24 },
      ],
    },
    {
      id: 'invoices',
      name: 'Invoice reminders',
      project: 'Internal',
      tone: 'gray',
      cadence: 'On the 1st of every month',
      prompt: 'Find invoices that are more than 14 days late and send each client a friendly reminder from my address.',
      runs: firsts,
      duration: 3 * MIN,
      cost: 0.3,
      history: [
        { at: lastBefore(firsts), outcome: 'failed', summary: 'The accounting app logged it out', cost: 0.12 },
      ],
    },
    {
      id: 'evals',
      name: 'Nightly evals',
      project: 'Evalkit',
      tone: 'teal',
      cadence: 'Every night at 2:00',
      prompt: 'Run the full eval suite against the latest model and flag anything that dropped more than two points.',
      runs: daily(now, 2, 0),
      duration: 20 * MIN,
      paused: true,
      cost: 4.8,
      history: [
        { at: lastBefore(daily(now, 2, 0)) - 2 * DAY, outcome: 'done', summary: 'All 412 cases passed', cost: 4.62 },
      ],
    },
  ]
}
