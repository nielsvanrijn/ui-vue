import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

export type ArdKind = 'llm' | 'tool' | 'agent'

export interface ArdAgent {
  id: string
  name: string
  /** Any CSS color for its pixel mark */
  color: string
  /** Nine 0/1 values for its pixel mark; one from the id when left out */
  mark?: number[]
}

export interface ArdStep {
  id: string
  label: string
  kind: ArdKind
  /** Seconds from the start of the run */
  start: number
  /** Seconds; left out while it runs */
  duration?: number
  /** 1 puts the step under the sub-agent that took it */
  depth?: 0 | 1
  /** The app of a tool call: a known name (GitHub, Postgres, Slack, …) or a name with an Iconify icon */
  app?: string | { name: string, icon: string }
  /** The sub-agent of an agent step */
  agent?: ArdAgent
  failed?: boolean
  error?: string
  tokens?: { in: number, out: number }
  /** In euros */
  cost?: number
  input?: string
  output?: string
}

export interface ArdRun {
  id: string
  title: string
  agent: ArdAgent
  model: string
  /** Epoch ms */
  startedAt: number
  /** How long the whole run took, in seconds – left out while it runs */
  total?: number
  steps: ArdStep[]
}

export const KIND_LABEL: Record<ArdKind, string> = { llm: 'Thinking', tool: 'Tool call', agent: 'Sub-agent' }

const APP_ICON: Record<string, string> = {
  GitHub: 'i-simple-icons-github',
  Postgres: 'i-simple-icons-postgresql',
  Slack: 'i-simple-icons-slack',
  Linear: 'i-simple-icons-linear',
  Notion: 'i-simple-icons-notion',
  Stripe: 'i-simple-icons-stripe',
  Vercel: 'i-simple-icons-vercel',
  Figma: 'i-simple-icons-figma',
}
export function appOf(step: ArdStep) {
  if (!step.app) return undefined
  if (typeof step.app !== 'string') return step.app
  return { name: step.app, icon: APP_ICON[step.app] ?? 'i-hugeicons-wrench-01' }
}

const BUILDER: ArdAgent = { id: 'builder', name: 'Builder', color: '#0190fe', mark: [1, 1, 1, 0, 1, 0, 1, 0, 1] }
const REVIEWER: ArdAgent = { id: 'reviewer', name: 'Reviewer', color: '#a651f0', mark: [1, 0, 1, 0, 1, 0, 1, 0, 1] }
const GUARD: ArdAgent = { id: 'guard', name: 'Guard', color: '#13b3a0', mark: [1, 0, 1, 1, 0, 1, 0, 1, 0] }

export const SAMPLE_RUN: ArdRun = {
  id: 'run_8f2c',
  title: 'Migrate users table',
  agent: BUILDER,
  model: 'Opus 5.5',
  startedAt: new Date(2026, 11, 17, 21, 39, 12).getTime(),
  total: 60,
  steps: [
    { id: 'plan', label: 'Plan the migration', kind: 'llm', start: 0, duration: 3.2, tokens: { in: 6200, out: 820 }, cost: 0.1, input: 'Split users into accounts and profiles without downtime.', output: '1. Read the schema and past migrations\n2. Write 0042 with up and down\n3. Dry run on staging\n4. Open a pull request' },
    { id: 'schema', label: 'Read the schema', kind: 'tool', app: 'GitHub', start: 3.2, duration: 1.4, input: 'db/schema.sql', output: '23 tables · users has 41 columns' },
    { id: 'migrations', label: 'Read 14 migrations', kind: 'tool', app: 'GitHub', start: 4.6, duration: 3.2, input: 'db/migrations/0028 … 0041', output: '14 files · the last 3 touch users' },
    { id: 'write', label: 'Write migration 0042', kind: 'llm', start: 7.8, duration: 6.3, tokens: { in: 18640, out: 2104 }, cost: 0.41, input: 'Write 0042_split_users with an up and a down step. Copy in batches of 5,000 and keep a view named users for old reads.', output: 'CREATE TABLE accounts (…);\nCREATE TABLE profiles (…);\nINSERT INTO accounts SELECT … LIMIT 5000;\nCREATE VIEW users AS SELECT … ;' },
    { id: 'pr', label: 'Open pull request #491', kind: 'tool', app: 'GitHub', start: 14.1, duration: 0.9, input: 'Split users into accounts and profiles', output: 'github.com/acme/api/pull/491' },
    { id: 'review', label: 'Reviewer checks the diff', kind: 'agent', agent: REVIEWER, start: 15, duration: 7.4, tokens: { in: 9820, out: 940 }, cost: 0.12, input: 'Review #491 – bugs and data loss first.', output: 'Approved with one note: add an index on profiles.account_id.' },
    { id: 'tests', label: 'Run the test suite', kind: 'tool', app: 'GitHub', depth: 1, start: 15.6, duration: 5.2, input: 'actions: test.yml on #491', output: '1,204 passed · 0 failed' },
    { id: 'comment', label: 'Write the review', kind: 'llm', depth: 1, start: 20.8, duration: 1.6, tokens: { in: 1900, out: 310 }, cost: 0.03, input: 'The diff, the test results and the review checklist.', output: 'Looks right. Add an index on profiles.account_id before the backfill.' },
    { id: 'dry1', label: 'Dry run on staging', kind: 'tool', app: 'Postgres', start: 22.4, duration: 1.6, failed: true, error: 'Lock timeout – another job held users for 30s', input: 'BEGIN; RUN 0042 ON staging; ROLLBACK;' },
    { id: 'dry2', label: 'Dry run on staging · retry', kind: 'tool', app: 'Postgres', start: 24.1, duration: 9.6, input: 'BEGIN; RUN 0042 ON staging; ROLLBACK;', output: 'OK · 1.2M rows copied in 9.1s · rolled back' },
    { id: 'index', label: 'Add the missing index', kind: 'llm', start: 33.7, duration: 2.5, tokens: { in: 3100, out: 450 }, cost: 0.05, input: 'Reviewer: add an index on profiles.account_id.', output: 'CREATE INDEX profiles_account_id_idx ON profiles (account_id);' },
    { id: 'update', label: 'Update pull request #491', kind: 'tool', app: 'GitHub', start: 36, duration: 0.9, input: 'Push: add profiles_account_id_idx', output: '1 commit pushed' },
    { id: 'retest', label: 'Run the test suite again', kind: 'tool', app: 'GitHub', start: 37.1, duration: 5.4, input: 'actions: test.yml on #491', output: '1,206 passed · 0 failed' },
    { id: 'guard', label: 'Guard checks the data rules', kind: 'agent', agent: GUARD, start: 37.4, duration: 7.4, tokens: { in: 2600, out: 300 }, cost: 0.04, input: 'Check 0042 against the data rules: no personal data in logs, access stays the same.', output: 'Passed – no personal data logged, access rules unchanged.' },
    { id: 'pii', label: 'Scan the logs for personal data', kind: 'tool', app: 'Postgres', depth: 1, start: 37.8, duration: 3.4, input: 'SELECT … FROM migration_log WHERE run = 0042', output: '0 matches in 18,420 lines' },
    { id: 'rules', label: 'Check the access rules', kind: 'llm', depth: 1, start: 41.2, duration: 3.2, tokens: { in: 1800, out: 260 }, cost: 0.03, input: 'Grants on users, accounts and profiles before and after 0042.', output: 'The same roles can read the same columns – the users view keeps old reads working.' },
    { id: 'final', label: 'Dry run on staging · final', kind: 'tool', app: 'Postgres', start: 44.7, duration: 8.4, input: 'BEGIN; RUN 0042 ON staging; ROLLBACK;', output: 'OK · 1.2M rows copied in 8.2s · rolled back' },
    { id: 'counts', label: 'Compare row counts', kind: 'tool', app: 'Postgres', start: 53.2, duration: 1.4, input: 'SELECT count(*) FROM users, accounts, profiles', output: 'users 1,204,118 · accounts 1,204,118 · profiles 1,204,118' },
    { id: 'summary', label: 'Write the summary', kind: 'llm', start: 54.6, duration: 3.3, tokens: { in: 16400, out: 1100 }, cost: 0.22, input: 'Everything above.', output: 'Migration 0042 is ready: dry runs pass, row counts match, review approved. One retry after a lock timeout.' },
    { id: 'post', label: 'Post the result', kind: 'tool', app: 'Slack', start: 57.9, duration: 0.9, input: '#eng-db', output: 'Posted the summary in #eng-db' },
    { id: 'ask', label: 'Ask Alex to approve', kind: 'tool', app: 'Slack', start: 58.8, duration: 0.8, input: '@alex', output: 'Sent – waiting for a reply' },
  ],
}

/**
 * Plays a run in real time from `from` seconds: steps appear as they begin. When it is done it
 * holds for `hold` seconds and starts again. Stop freezes it where it is; Rerun starts it over.
 */
export function usePlayback(run: ArdRun, opts: { from?: number, hold?: number } = {}) {
  const total = run.total ?? Math.max(...run.steps.map(s => s.start + (s.duration ?? 0)))
  const elapsed = ref<number | undefined>(opts.from ?? 0)
  const stoppedAt = ref<number | null>(null)
  let t0 = 0
  let timer: ReturnType<typeof setInterval> | undefined
  let holdTimer: ReturnType<typeof setTimeout> | undefined

  function start(from: number) {
    clearInterval(timer)
    clearTimeout(holdTimer)
    stoppedAt.value = null
    t0 = performance.now() - from * 1000
    elapsed.value = from
    timer = setInterval(() => {
      const e = (performance.now() - t0) / 1000
      if (e < total) {
        elapsed.value = e
        return
      }
      clearInterval(timer)
      elapsed.value = undefined
      holdTimer = setTimeout(() => start(0), (opts.hold ?? 8) * 1000)
    }, 100)
  }
  onMounted(() => {
    // Reduced motion: show the finished run instead of playing it
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) elapsed.value = undefined
    else start(opts.from ?? 0)
  })
  onBeforeUnmount(() => {
    clearInterval(timer)
    clearTimeout(holdTimer)
  })

  const shown = computed<ArdRun>(() => {
    const at = stoppedAt.value
    if (at != null) {
      // Stopped: what had begun, cut off at the stop
      const steps = run.steps.filter(s => s.start <= at).map(s => (s.duration == null || s.start + s.duration > at ? { ...s, duration: at - s.start } : s))
      return { ...run, steps, total: at }
    }
    return elapsed.value == null ? { ...run, total } : { ...run, total: undefined }
  })

  return {
    run: shown,
    elapsed: computed(() => (stoppedAt.value != null ? undefined : elapsed.value)),
    stop() {
      if (elapsed.value == null) return
      clearInterval(timer)
      stoppedAt.value = elapsed.value
      elapsed.value = undefined
    },
    rerun: () => start(0),
  }
}

// --- Formatting

/** 4.5s, 43s, 1m 00s */
export function secs(s: number, exact = false) {
  if (s < 10 && (exact || s % 1 !== 0)) return `${s.toFixed(1)}s`
  if (s < 60) return `${Math.floor(s)}s`
  return `${Math.floor(s / 60)}m ${String(Math.floor(s % 60)).padStart(2, '0')}s`
}
export function axisLabel(s: number) {
  if (s < 60) return `${+s.toFixed(1)}s`
  const m = Math.floor(s / 60)
  const r = Math.round(s % 60)
  return r ? `${m}m ${r}s` : `${m}m`
}
export function euro(v: number) {
  return `€${v.toFixed(2)}`
}
export function kTokens(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(Math.round(n))
}
export function hhmm(ms: number) {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const STEPS = [0.5, 1, 2, 5, 10, 15, 20, 30, 60, 120, 300, 600, 900, 1800, 3600]
/** A round tick step and the axis end for a run of `span` seconds */
export function niceAxis(span: number) {
  const want = Math.max(1, span * 1.08)
  const step = STEPS.find(s => Math.ceil(want / s) <= 8) ?? 3600
  return { step, max: Math.ceil(want / step) * step }
}
