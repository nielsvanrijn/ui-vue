export type AgentStatus = 'working' | 'idle' | 'paused'

export interface AgentApp {
  name: string
  /** Iconify name of the app's logo */
  icon: string
  /** Colour of a one-colour logo */
  color?: string
}

export interface AgentRecent {
  title: string
  state: 'running' | 'done' | 'failed'
  at: string
}

export interface Agent {
  id: string
  name: string
  role: string
  /** Any CSS colour; the mark is drawn in it */
  color: string
  /** Model name, e.g. "Opus 5.5" – its maker's logo comes from the name */
  model: string
  status: AgentStatus
  /** What a working agent does right now */
  doing?: string
  /** Steps a working agent moves through; the screen shows them in turn as live updates */
  steps?: string[]
  /** When an idle or paused agent last ran */
  lastRun?: string
  /** Runs this week */
  runs: number
  /** Spend this week, in euro */
  cost: number
  /** Runs per day, oldest first (14 days) */
  daily?: number[]
  owner?: string
  instructions?: string
  skills?: string[]
  apps?: AgentApp[]
  recent?: AgentRecent[]
  /** The 3×3 mark as cell indices (0–8, row by row); an identicon from the id when left out */
  mark?: number[]
}

export interface NewAgent {
  name: string
  role: string
  model: string
  color: string
}

export const MODELS = ['Opus 5.5', 'Sonnet 5.5', 'Haiku 5.5', 'GPT-6', 'GPT-6 mini', 'Gemini 3.8 Pro', 'Gemini 3.8 Flash', 'Grok 5']
export const DEFAULT_MODEL = 'Sonnet 5.5'

export const COLORS = ['#0190fe', '#a651f0', '#13b3a0', '#ee3e9e', '#f28a2e', '#e8b000']

/** Logo of a model's maker, from its name */
export function modelIcon(model: string) {
  const m = model.toLowerCase()
  if (/opus|sonnet|haiku|claude/.test(m)) return 'i-logos-claude-icon'
  if (/gpt|o\d/.test(m)) return 'i-simple-icons-openai'
  if (/gemini/.test(m)) return 'i-selfhst-google-gemini'
  if (/grok/.test(m)) return 'i-selfhst-grok'
  return 'i-hugeicons-ai-brain-01'
}

/** Logos drawn in black that need inverting on a dark background */
export function monoLogo(icon: string) {
  return icon === 'i-selfhst-grok'
}

export function euro(v: number, cents = false) {
  return `€${cents ? v.toFixed(2) : Math.round(v)}`
}

const github = { name: 'GitHub', icon: 'i-simple-icons-github' }
const linear = { name: 'Linear', icon: 'i-simple-icons-linear', color: '#5e6ad2' }
const slack = { name: 'Slack', icon: 'i-logos-slack-icon' }
const drive = { name: 'Google Drive', icon: 'i-logos-google-drive' }
const gmail = { name: 'Gmail', icon: 'i-logos-google-gmail' }
const hubspot = { name: 'HubSpot', icon: 'i-simple-icons-hubspot', color: '#ff7a59' }
const stripe = { name: 'Stripe', icon: 'i-selfhst-stripe' }
const web = { name: 'Web', icon: 'i-simple-icons-openai' }

export const SAMPLE_AGENTS: Agent[] = [
  {
    id: 'builder',
    name: 'Builder',
    role: 'Writes and ships code',
    color: '#0190fe',
    model: 'Opus 5.5',
    status: 'working',
    doing: 'Running the migration on staging',
    steps: ['Running the migration on staging', 'Checking 48,210 rows', 'Writing the summary for review'],
    runs: 38,
    cost: 46.2,
    daily: [2, 5, 3, 4, 2, 2, 5, 9, 3, 8, 8, 3, 4, 3],
    owner: 'Alex Morgan',
    instructions: 'You work in the Fieldwork monorepo. Keep pull requests small, write tests first and never deploy to production without a person approving it. When a migration touches user data, run it on staging first and post the row counts in #eng before and after. Ask in #eng when a change spans more than one service.',
    skills: ['Code review', 'Release notes', 'Spreadsheet analysis'],
    apps: [github, linear, slack],
    recent: [
      { title: 'Migrate users table', state: 'running', at: 'now' },
      { title: 'Fix flaky checkout test', state: 'done', at: '3 hours ago' },
      { title: 'Billing webhooks', state: 'done', at: 'yesterday' },
    ],
    mark: [0, 1, 2, 4, 6, 8],
  },
  {
    id: 'reviewer',
    name: 'Reviewer',
    role: 'Reviews pull requests',
    color: '#a651f0',
    model: 'Sonnet 5.5',
    status: 'working',
    doing: 'Writing comments on PR #482',
    steps: ['Writing comments on PR #482', 'Running the test suite', 'Approving PR #482'],
    runs: 64,
    cost: 21.8,
    daily: [4, 6, 5, 3, 4, 2, 6, 5, 7, 4, 6, 5, 3, 4],
    owner: 'Alex Morgan',
    instructions: 'Review every pull request in the Fieldwork monorepo for bugs, missing tests and naming. Be specific and kind; suggest the fix in a code block.',
    skills: ['Code review'],
    apps: [github, slack],
    recent: [
      { title: 'Review PR #482', state: 'running', at: 'now' },
      { title: 'Review PR #479', state: 'done', at: '1 hour ago' },
    ],
    mark: [0, 2, 4, 6, 8],
  },
  {
    id: 'writer',
    name: 'Writer',
    role: 'Drafts posts, emails and notes',
    color: '#ee3e9e',
    model: 'Sonnet 5.5',
    status: 'working',
    doing: 'Drafting the release highlights',
    steps: ['Drafting the release highlights', 'Matching the brand voice', 'Sending the draft to Priya'],
    runs: 27,
    cost: 12.4,
    daily: [1, 2, 3, 1, 2, 2, 1, 3, 2, 2, 4, 1, 2, 1],
    owner: 'Alex Morgan',
    instructions: 'Write in Fieldwork\'s tone – short, warm, no jargon. Drafts go to Drive; never send an email yourself.',
    skills: ['Brand voice', 'Release notes'],
    apps: [drive, slack, gmail],
    recent: [
      { title: 'Release notes 2.14', state: 'running', at: 'now' },
      { title: 'Onboarding emails', state: 'done', at: '3 hours ago' },
    ],
    mark: [0, 1, 2, 6, 7, 8],
  },
  {
    id: 'ops',
    name: 'Ops',
    role: 'Keeps data and tools tidy',
    color: '#13b3a0',
    model: 'GPT-6 mini',
    status: 'idle',
    lastRun: '20 minutes ago',
    runs: 112,
    cost: 8.6,
    daily: [8, 7, 9, 8, 6, 9, 8, 7, 9, 8, 7, 9, 8, 9],
    owner: 'Jonas Weber',
    instructions: 'Keep HubSpot, Stripe and GitHub in step: merge duplicate contacts, close stale issues and flag failed payments.',
    skills: ['Spreadsheet analysis'],
    apps: [hubspot, stripe, github],
    recent: [
      { title: 'Merge duplicate contacts', state: 'done', at: '20 minutes ago' },
      { title: 'Close stale issues', state: 'done', at: '2 hours ago' },
    ],
    mark: [1, 3, 4, 5, 7],
  },
  {
    id: 'researcher',
    name: 'Researcher',
    role: 'Reads widely, writes cited briefs',
    color: '#f28a2e',
    model: 'Gemini 3.8 Pro',
    status: 'idle',
    lastRun: 'yesterday',
    runs: 9,
    cost: 31.5,
    daily: [0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 2, 1, 0, 1],
    owner: 'Alex Morgan',
    instructions: 'Read widely before you write. Every claim gets a source; say plainly when sources disagree.',
    skills: ['Deep research', 'Competitor watch'],
    apps: [web, drive],
    recent: [{ title: 'Pricing of rivals', state: 'done', at: 'yesterday' }],
    mark: [0, 1, 2, 3, 4, 5, 6, 8],
  },
  {
    id: 'support',
    name: 'Support',
    role: 'Answers customer questions',
    color: '#8e8e93',
    model: 'Grok 5',
    status: 'paused',
    lastRun: 'last week',
    runs: 0,
    cost: 0,
    daily: [6, 5, 7, 4, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    owner: 'Mara Lind',
    instructions: 'Answer customer questions from the help center. Hand anything about refunds to a person.',
    skills: ['Notes to tasks'],
    apps: [gmail, slack],
    recent: [{ title: 'Answer #help backlog', state: 'failed', at: 'last week' }],
    mark: [0, 1, 2, 3, 4, 5],
  },
]
