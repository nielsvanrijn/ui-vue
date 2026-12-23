export interface AivAgent {
  id: string
  name: string
  /** The agent that started it – the one without one is the lead */
  parent?: string
  /** Seconds into the run it branches off */
  start?: number
  /** Any CSS colour; the branch palette in turn when left out */
  tone?: string
  /** Its 3×3 mark row by row, e.g. '111101111' */
  mark?: string
}

export interface AivStep {
  id: string
  agent: string
  label: string
  /** Seconds into the run */
  start: number
  end: number
  tokens?: number
  failed?: boolean
  /** What went in and what came out */
  input?: string
  output?: string
  /** A query or change */
  code?: string
  /** Why it failed, in words */
  error?: string
  /** A short fact for the list, e.g. "1,284 events" */
  detail?: string
  /** In dollars */
  cost?: number
}

export interface AivResult {
  finding: string
  fix?: string
}

export interface AivUsage {
  model: string
  provider?: string
  /** Iconify name of the provider's logo */
  logo?: string
  /** Time to first token in ms */
  firstToken?: number
  /** Tokens per second */
  speed?: number
  input: number
  cached: number
  output: number
  /** In dollars */
  cost?: number
}

export const SAMPLE_AGENTS: AivAgent[] = [
  { id: 'lead', name: 'Incident lead', mark: '000111101' },
  { id: 'errors', name: 'Error tracker', parent: 'lead', start: 2.6, mark: '111010101' },
  { id: 'code', name: 'Code reader', parent: 'lead', start: 2.6, mark: '010101111' },
  { id: 'db', name: 'Database', parent: 'lead', start: 2.6, mark: '010111111' },
  { id: 'fix', name: 'Fix writer', parent: 'lead', start: 16.3, mark: '111000111' },
]

export const SAMPLE_STEPS: AivStep[] = [
  { id: 's1', agent: 'lead', label: 'Plan', start: 0, end: 2.4, tokens: 2400, cost: 0.004, input: 'p95 latency on /checkout jumped from 180 ms to 2.4 s at 12:09 in eu-west.', output: 'Three leads in parallel: errors since 12:00, commits deployed this morning, the database.' },
  { id: 's2', agent: 'errors', label: 'Search Sentry', start: 2.9, end: 7.4, tokens: 8200, cost: 0.013, detail: '1,284 events', input: 'Errors on checkout-api since 12:00', output: '1,284 events, 97 % of them TimeoutError on the connection pool.', code: 'is:unresolved service:checkout-api\nfirstSeen:>2024-11-14T12:00' },
  { id: 's3', agent: 'code', label: 'Search commits', start: 2.9, end: 5.9, tokens: 5600, cost: 0.009, detail: '3 commits', input: 'Commits deployed to eu-west today', output: '3 commits – one of them touches config/database.yml.' },
  { id: 's4', agent: 'db', label: 'Query', start: 2.9, end: 5.2, tokens: 1200, cost: 0.002, failed: true, error: 'The query timed out after 2 s – the pool had no free connection to run it on.', code: 'SELECT state, count(*)\nFROM pg_stat_activity\nGROUP BY state;' },
  { id: 's5', agent: 'code', label: 'Read diff', start: 6, end: 10, tokens: 10400, cost: 0.017, detail: 'PR #4127', input: 'PR #4127 – Tune database settings', output: 'pool: 40 → 10 in config/database.yml, merged this morning.', code: '- pool: 40\n+ pool: 10' },
  { id: 's6', agent: 'db', label: 'Query again', start: 6, end: 8.8, tokens: 3600, cost: 0.006, detail: '24 rows', input: 'The same query on a reserved connection', output: '10 active, 0 idle, 14 requests waiting for a slot.' },
  { id: 's7', agent: 'errors', label: 'Group errors', start: 7.5, end: 10.5, tokens: 6800, cost: 0.011, detail: '2 groups', output: 'TimeoutError: pool exhausted (1,246) and a stray 502 from the CDN (38).' },
  { id: 's8', agent: 'db', label: 'Read slow log', start: 8.8, end: 12.2, tokens: 4200, cost: 0.007, detail: '10 of 10 busy', output: 'No slow queries – every query ran under 40 ms once it had a connection.' },
  { id: 's9', agent: 'lead', label: 'Correlate', start: 13.4, end: 16.3, tokens: 4100, cost: 0.007, output: 'The smaller pool fills up under eu-west traffic; requests queue for a connection, the queries stay fast.' },
  { id: 's10', agent: 'fix', label: 'Draft the fix', start: 16.8, end: 21.4, tokens: 6000, cost: 0.010, detail: '1 file', output: 'Set the pool back to 40 in config/database.yml.', code: '- pool: 10\n+ pool: 40' },
  { id: 's11', agent: 'lead', label: 'Decide', start: 22.5, end: 26.4, tokens: 3500, cost: 0.006, output: 'Root cause found – the fix waits for your approval.' },
]

export const SAMPLE_RESULT: AivResult = {
  finding: 'PR #4127 lowered the database pool from 40 to 10. Under eu-west\'s traffic every connection was taken by 12:09, so requests waited for a slot – the queries themselves stayed fast.',
  fix: 'Set the pool\'s default back to 40 in config/database.yml',
}

export const SAMPLE_USAGE: AivUsage = {
  model: 'Claude Opus 5.5',
  provider: 'Anthropic',
  logo: 'i-logos-claude-icon',
  firstToken: 420,
  speed: 86,
  input: 16_600,
  cached: 30_200,
  output: 9_200,
  cost: 0.087,
}

/** 1.2k, 56.0k */
export function k(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n))
}
