export type SkillSource = 'builtin' | 'yours' | 'community'
export type SkillTone = 'blue' | 'pink' | 'orange' | 'teal' | 'green' | 'purple' | 'amber' | 'indigo'

export interface Skill {
  id: string
  name: string
  description: string
  category: string
  /** Iconify name */
  icon?: string
  tone?: SkillTone
  source: SkillSource
  /** Community author, e.g. "lena" */
  author?: string
  version?: string
  installed?: boolean
  enabled?: boolean
  /** Runs this week */
  uses?: number
  /** People using a community or built-in skill */
  installs?: number
  /** Things you might say that make it step in */
  triggers?: string[]
  /** What it does, in order */
  steps?: string[]
  /** Runs per day for the last 14 days, oldest first */
  daily?: number[]
  /** Apps and rights it uses */
  needs?: string[]
  usedIn?: { task: string, at: string }[]
}

export interface SkillLabels {
  skills?: string
  installed?: string
  discover?: string
  discoverSub?: string
  install?: string
  installing?: string
  done?: string
  runsWhen?: string
  steps?: string
  needs?: string
  ranLately?: string
  newSkill?: string
  search?: string
}

export const DEFAULT_LABELS: Required<SkillLabels> = {
  skills: 'Skills',
  installed: 'Installed',
  discover: 'Discover',
  discoverSub: 'Skills others use – add one and your agent can do it right away',
  install: 'Install',
  installing: 'Installing',
  done: 'Installed',
  runsWhen: 'Steps in when you say',
  steps: 'What it does',
  needs: 'What it needs',
  ranLately: 'Ran lately',
  newSkill: 'New skill',
  search: 'Search skills',
}

export const TONE_ICON: Record<string, string> = {
  Writing: 'i-hugeicons-quill-write-01',
  Research: 'i-hugeicons-search-01',
  Engineering: 'i-hugeicons-code',
  Data: 'i-hugeicons-chart-column',
  Documents: 'i-hugeicons-file-01',
}

export function sourceLabel(s: Skill) {
  if (s.source === 'yours') return 'Yours'
  if (s.source === 'builtin') return 'Built-in'
  return s.author ? `@${s.author}` : 'Community'
}

export function compact(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 1 : 1).replace(/\.0$/, '')}K` : String(n)
}

export const SAMPLE_SKILLS: Skill[] = [
  {
    id: 'voice',
    name: 'Brand voice',
    description: 'Writes in Fieldwork\'s tone – short, warm, no jargon',
    category: 'Writing',
    icon: 'i-hugeicons-quill-write-01',
    tone: 'pink',
    source: 'yours',
    version: '1.4',
    installed: true,
    enabled: true,
    uses: 46,
    triggers: ['Write this in our voice', 'Draft an email to a client', 'Make this sound like us'],
    steps: ['Reads the brand guide in Drive', 'Rewrites in short sentences, active voice', 'Swaps jargon for plain words', 'Checks British spelling'],
    daily: [7, 3, 6, 7, 2, 2, 7, 3, 4, 6, 9, 9, 8, 5],
    needs: ['Read files in Google Drive'],
    usedIn: [{ task: 'Weekly update', at: '40 minutes ago' }, { task: 'Onboarding emails', at: '3 hours ago' }],
  },
  {
    id: 'weekly',
    name: 'Weekly report',
    description: 'Turns a week of work into a one-page update',
    category: 'Writing',
    icon: 'i-hugeicons-calendar-03',
    tone: 'orange',
    source: 'builtin',
    installed: true,
    enabled: true,
    uses: 4,
    triggers: ['Write the weekly update', 'What happened this week?'],
    steps: ['Collects closed tasks and merged pull requests', 'Groups them by project', 'Writes one page with what\'s next'],
    daily: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1],
    needs: ['Read issues in Linear', 'Read pull requests in GitHub'],
    usedIn: [{ task: 'Weekly update', at: '40 minutes ago' }],
  },
  {
    id: 'notes',
    name: 'Meeting notes',
    description: 'Notes and next steps from a call recording',
    category: 'Documents',
    icon: 'i-hugeicons-mic-01',
    tone: 'teal',
    source: 'builtin',
    installed: true,
    enabled: false,
    uses: 0,
    triggers: ['Summarise the call', 'What did we agree on?'],
    steps: ['Transcribes the recording', 'Pulls out decisions and owners', 'Posts the notes to the thread'],
    daily: [2, 1, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    needs: ['Read recordings in Google Drive'],
  },
  {
    id: 'research',
    name: 'Deep research',
    description: 'Reads widely, checks sources, writes a cited brief',
    category: 'Research',
    icon: 'i-hugeicons-globe-02',
    tone: 'blue',
    source: 'builtin',
    installed: true,
    enabled: true,
    uses: 7,
    triggers: ['Research this for me', 'What does the market say about…'],
    steps: ['Plans the questions', 'Reads 20–40 sources', 'Checks claims against each other', 'Writes a brief with citations'],
    daily: [0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 2, 1, 0, 1],
    needs: ['Browse the web'],
    usedIn: [{ task: 'Pricing of rivals', at: 'yesterday' }],
  },
  {
    id: 'rivals',
    name: 'Competitor watch',
    description: 'Spots price, product and campaign changes on rivals\' sites',
    category: 'Research',
    icon: 'i-hugeicons-search-01',
    tone: 'purple',
    source: 'community',
    author: 'lena',
    version: '2.0',
    installed: true,
    enabled: true,
    uses: 14,
    installs: 5200,
    triggers: ['What changed at our rivals?', 'Watch their pricing page'],
    steps: ['Visits the pages you list every morning', 'Compares them with yesterday', 'Posts what changed to #marketing'],
    daily: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    needs: ['Browse the web', 'Post in Slack'],
    usedIn: [{ task: 'Morning check', at: '6 hours ago' }],
  },
  {
    id: 'review',
    name: 'Code review',
    description: 'Reviews a pull request for bugs, tests and naming',
    category: 'Engineering',
    icon: 'i-hugeicons-git-pull-request',
    tone: 'green',
    source: 'builtin',
    installed: true,
    enabled: true,
    uses: 64,
    triggers: ['Review this PR', 'Is this safe to merge?'],
    steps: ['Reads the diff and the tests', 'Flags bugs and missing tests', 'Suggests clearer names', 'Leaves comments on the pull request'],
    daily: [4, 6, 5, 3, 4, 2, 6, 5, 7, 4, 6, 5, 3, 4],
    needs: ['Read and comment on pull requests in GitHub'],
    usedIn: [{ task: 'Review PR #482', at: 'now' }, { task: 'Review PR #479', at: '1 hour ago' }],
  },
  {
    id: 'release',
    name: 'Release notes',
    description: 'Writes release notes people outside engineering can read',
    category: 'Engineering',
    icon: 'i-hugeicons-code',
    tone: 'amber',
    source: 'yours',
    version: '0.9',
    installed: true,
    enabled: true,
    uses: 3,
    triggers: ['Write the release notes', 'What shipped in 2.14?'],
    steps: ['Reads the merged pull requests', 'Leaves out internal changes', 'Writes what changed for customers'],
    daily: [0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1],
    needs: ['Read pull requests in GitHub'],
    usedIn: [{ task: 'Release notes 2.14', at: 'now' }],
  },
  {
    id: 'sheets',
    name: 'Spreadsheet analysis',
    description: 'Cleans a sheet, finds the trend and says it in a sentence',
    category: 'Data',
    icon: 'i-hugeicons-grid-table',
    tone: 'green',
    source: 'builtin',
    installed: true,
    enabled: true,
    uses: 11,
    triggers: ['What does this sheet say?', 'Clean up this export'],
    steps: ['Fixes headers and types', 'Finds the trend and the outliers', 'Sums it up in one sentence'],
    daily: [1, 0, 1, 1, 0, 1, 1, 2, 1, 0, 1, 1, 2, 1],
    needs: ['Read files in Google Drive'],
    usedIn: [{ task: 'Churn analysis for May', at: 'yesterday' }],
  },
  {
    id: 'charts',
    name: 'Chart maker',
    description: 'Picks the right chart for the numbers and draws it',
    category: 'Data',
    icon: 'i-hugeicons-chart-column',
    tone: 'indigo',
    source: 'community',
    author: 'mika',
    version: '1.2',
    installed: true,
    enabled: true,
    uses: 5,
    installs: 9100,
    triggers: ['Chart this', 'Make a graph of…'],
    steps: ['Reads the numbers', 'Picks bar, line or table', 'Draws it in your colours'],
    daily: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0],
    needs: ['Read files in Google Drive'],
  },
  {
    id: 'pdf',
    name: 'PDF forms',
    description: 'Reads and fills in PDF forms from your documents',
    category: 'Documents',
    icon: 'i-hugeicons-file-01',
    tone: 'orange',
    source: 'community',
    author: 'sam',
    installs: 8400,
    triggers: ['Fill in this form'],
    steps: ['Reads the form fields', 'Finds the answers in your documents', 'Fills in and flags what it couldn\'t'],
    needs: ['Read files in Google Drive'],
  },
  {
    id: 'translate',
    name: 'Translate & localize',
    description: 'Translates and adapts copy for each market',
    category: 'Writing',
    icon: 'i-hugeicons-translate',
    tone: 'teal',
    source: 'builtin',
    installs: 12900,
    triggers: ['Translate this into German', 'Localize the landing page'],
    steps: ['Translates the copy', 'Adapts dates, money and idioms', 'Keeps your glossary'],
  },
  {
    id: 'slides',
    name: 'Slide deck',
    description: 'Turns a brief into a short, clean deck',
    category: 'Documents',
    icon: 'i-hugeicons-presentation-01',
    tone: 'purple',
    source: 'builtin',
    installs: 10300,
    triggers: ['Make slides from this'],
    steps: ['Outlines the story', 'Writes one idea per slide', 'Lays it out in your template'],
    needs: ['Create files in Google Drive'],
  },
  {
    id: 'invoices',
    name: 'Invoice extraction',
    description: 'Pulls amounts, dates and vendors out of invoices',
    category: 'Data',
    icon: 'i-hugeicons-invoice-01',
    tone: 'amber',
    source: 'community',
    author: 'jo',
    installs: 3400,
    triggers: ['Read these invoices'],
    steps: ['Reads each invoice', 'Pulls out vendor, date and amount', 'Adds a row to your sheet'],
    needs: ['Read Gmail attachments', 'Edit Google Sheets'],
  },
  {
    id: 'interviews',
    name: 'Interview synthesis',
    description: 'Finds the patterns across customer interviews',
    category: 'Research',
    icon: 'i-hugeicons-user-search-01',
    tone: 'pink',
    source: 'community',
    author: 'nora',
    installs: 2000,
    triggers: ['What did customers say?'],
    steps: ['Reads every transcript', 'Clusters what people said', 'Quotes the strongest lines'],
  },
  {
    id: 'tasks',
    name: 'Notes to tasks',
    description: 'Turns any notes into tasks with owners and dates',
    category: 'Documents',
    icon: 'i-hugeicons-task-01',
    tone: 'blue',
    source: 'builtin',
    installs: 7600,
    triggers: ['Make tasks from these notes'],
    steps: ['Finds the action items', 'Guesses owner and date', 'Creates them in Linear'],
    needs: ['Create issues in Linear'],
  },
]
