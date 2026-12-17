import type { BoardDestination, BoardLead, BoardOutput, BoardProject, BoardTone } from '../../agents/agent-board/board'

export type { BoardDestination, BoardLead, BoardOutput } from '../../agents/agent-board/board'

export interface HqAgent {
  id: string
  name: string
  /** Iconify name of the maker's logo; without it the agent gets its pixel mark */
  logo?: string
  /** Colour of its lines and bars */
  tone?: BoardTone
  model?: string
  /** What it is for */
  role?: string
}

export interface HqProject extends BoardProject {
  /** Where it opens */
  href?: string
}

export interface HqUpdate {
  id: string
  agent: string
  project: string
  text: string
  output?: string
  /** A short ref – "#603", "ENG-212" */
  ref?: string
  /** When it landed, epoch ms */
  at: number
}

export type HqDecision = { project: HqProject, agent?: HqAgent, approved: boolean }

const MIN = 60_000

export const SAMPLE_AGENTS: HqAgent[] = [
  { id: 'claude', name: 'Claude Code', logo: 'i-logos-claude-icon', tone: 'orange', model: 'Claude Opus 4.5', role: 'Support replies and backend work' },
  { id: 'codex', name: 'Codex', logo: 'i-simple-icons-openai', tone: 'blue', model: 'GPT-5 Codex', role: 'Pull requests on the API and the app' },
  { id: 'kenny', name: 'Kenny', tone: 'purple', model: 'Claude Sonnet 4.5', role: 'Turns sign-ups and tickets into issues' },
  { id: 'keith', name: 'Keith', tone: 'pink', model: 'Claude Sonnet 4.5', role: 'Writes the design system docs' },
  { id: 'remy', name: 'Remy', tone: 'teal', model: 'Claude Haiku 4.5', role: 'Runs the test suites' },
  { id: 'ivy', name: 'Ivy', tone: 'green', model: 'GPT-5 mini', role: 'Keeps the website copy fresh' },
]

export const SAMPLE_LEADS: BoardLead[] = [
  { id: 'atlas', name: 'Atlas', tone: 'blue', agents: ['claude', 'codex', 'kenny'] },
  { id: 'nova', name: 'Nova', tone: 'teal', agents: ['keith', 'remy', 'ivy'] },
]

export const SAMPLE_PROJECTS: HqProject[] = [
  { id: 'support', name: 'Support inbox', source: { name: 'Intercom', logo: 'i-simple-icons-intercom', color: '#1f8ded' } },
  { id: 'billing', name: 'billing-api', source: { name: 'GitHub', logo: 'i-simple-icons-github' } },
  { id: 'onboarding', name: 'Onboarding', source: { name: 'Linear', logo: 'i-simple-icons-linear', color: '#5e6ad2' } },
  { id: 'design', name: 'Design system', source: { name: 'Figma', logo: 'i-logos-figma' } },
  { id: 'website', name: 'Website', source: { name: 'Next.js', logo: 'i-hugeicons-folder-01' } },
]

export const SAMPLE_OUTPUTS: BoardOutput[] = [
  { id: 'replies', name: 'Replies' },
  { id: 'prs', name: 'Pull requests' },
  { id: 'tickets', name: 'Tickets' },
  { id: 'docs', name: 'Docs' },
  { id: 'runs', name: 'Test runs' },
]

export const SAMPLE_DESTINATIONS: BoardDestination[] = [
  { id: 'production', name: 'Production', icon: 'i-hugeicons-rocket-01', from: ['prs', 'runs'] },
  { id: 'customers', name: 'Customers', icon: 'i-hugeicons-user-multiple', from: ['replies'] },
  { id: 'backlog', name: 'Backlog', icon: 'i-hugeicons-task-01', from: ['tickets'] },
  { id: 'help', name: 'Help center', icon: 'i-hugeicons-book-open-01', from: ['docs'] },
]

type Seed = [agent: string, project: string, text: string, output: string | undefined, ref: string | undefined, minutesAgo: number]

// The newest of the day, as they show in Latest updates
const RECENT: Seed[] = [
  ['keith', 'design', 'Wrote the Card guidelines', 'docs', 'Card', 9],
  ['ivy', 'website', 'Updated the pricing page copy', 'prs', '#600', 14],
  ['claude', 'billing', 'Wrote the Stripe v2 migration', 'prs', '#601', 21],
  ['remy', 'website', 'Ran the checkout tests – all green', 'runs', 'Run 1288', 30],
  ['kenny', 'onboarding', 'Filed ENG-212 from 3 tickets', 'tickets', 'ENG-212', 38],
  ['codex', 'billing', 'Opened PR #598 – retry failed webhooks', 'prs', '#598', 52],
  ['claude', 'support', 'Answered 14 billing tickets', 'replies', '#4812', 64],
  ['keith', 'design', 'Documented the new Button tokens', 'docs', 'Button', 71],
  ['kenny', 'onboarding', 'Triaged 12 new tickets', 'tickets', 'ENG-179', 78],
  ['codex', 'onboarding', 'Opened a PR for the invite flow', 'prs', '#612', 84],
  ['codex', 'onboarding', 'Opened a PR for the invite flow', 'prs', '#611', 89],
]

// How many updates each agent sent where today, the recent ones included
const COUNTS: [agent: string, project: string, output: string | undefined, n: number, text: string][] = [
  ['claude', 'support', 'replies', 38, 'Answered a billing ticket'],
  ['claude', 'billing', 'prs', 18, 'Pushed a fix to the invoice job'],
  ['codex', 'billing', 'prs', 25, 'Opened a PR on the webhooks'],
  ['codex', 'onboarding', 'prs', 17, 'Opened a PR for the sign-up form'],
  ['kenny', 'onboarding', 'tickets', 20, 'Filed a ticket from a sign-up'],
  ['kenny', 'onboarding', undefined, 15, 'Read through 3 new sign-ups'],
  ['keith', 'design', 'docs', 23, 'Updated a component page'],
  ['remy', 'website', 'runs', 27, 'Ran the end-to-end tests'],
  ['ivy', 'website', 'prs', 22, 'Fixed copy on the landing page'],
]

/** Today's sample: 205 updates over the last ten hours, oldest first, timed against now */
export function sampleUpdates(now: number): HqUpdate[] {
  const list: HqUpdate[] = []
  let k = 0
  for (const [agent, project, output, n, text] of COUNTS) {
    const recent = RECENT.filter(r => r[0] === agent && r[1] === project && r[3] === output)
    for (let i = 0; i < n - recent.length; i++) {
      // Spread over 95 to 600 minutes ago, busier in the middle of the day
      const t = ((k * 0.618034) % 1)
      const ago = Math.round(95 + 505 * (t * t * (3 - 2 * t)))
      list.push({ id: `h${k++}`, agent, project, text, output, ref: output === 'prs' ? `#${520 + (k % 70)}` : undefined, at: now - ago * MIN })
    }
  }
  RECENT.forEach(([agent, project, text, output, ref, ago], i) => list.push({ id: `r${i}`, agent, project, text, output, ref, at: now - ago * MIN }))
  return list.sort((a, b) => a.at - b.at)
}

/** What keeps arriving in the sample; `asks` puts a sign-off on the project, `signed` clears it */
export const SAMPLE_STEPS: (Omit<HqUpdate, 'id' | 'at'> & { asks?: string, signed?: boolean })[] = [
  { agent: 'kenny', project: 'onboarding', text: 'Split ENG-212 into 3 sub-tasks', output: 'tickets', ref: 'ENG-215' },
  { agent: 'claude', project: 'support', text: 'Answered 6 refund questions', output: 'replies', ref: '#4830' },
  { agent: 'remy', project: 'website', text: 'Ran the pricing page tests – all green', output: 'runs', ref: 'Run 1289' },
  { agent: 'claude', project: 'billing', text: 'Backfilled 2,184 invoices', output: 'prs', ref: '#603', asks: 'Sign off the Stripe v2 migration' },
  { agent: 'keith', project: 'design', text: 'Added dark mode to the Card docs', output: 'docs', ref: 'Card' },
  { agent: 'ivy', project: 'website', text: 'Rewrote the FAQ on refunds', output: 'prs', ref: '#605' },
  { agent: 'codex', project: 'onboarding', text: 'Fixed the invite email link', output: 'prs', ref: '#606' },
  { agent: 'claude', project: 'billing', text: 'Merged #603 after your sign-off', output: 'prs', ref: '#603', signed: true },
]

/** "now", "9 min", "2 h" */
export function ago(at: number, now: number) {
  const m = Math.max(0, Math.floor((now - at) / MIN))
  if (m < 1) return 'now'
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)} h`
}
