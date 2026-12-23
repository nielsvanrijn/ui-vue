import type { SwimLane, SwimTask } from '../../agents/handoff-swimlanes/handoff-swimlanes'

export interface ArhTask extends SwimTask {
  /** What the next task gets – shown as what changed hands */
  output?: string
  /** When it started, e.g. "14:02:12" */
  at?: string
}

/** One step of a run: task ids that are done, running and waiting for a person */
export interface ArhStep {
  done: string[]
  active: string[]
  waiting?: string[]
  failed?: string[]
  /** How long the step lasts when the run plays, in ms */
  ms?: number
}

export const SAMPLE_LANES: SwimLane[] = [
  { id: 'you', name: 'You', kind: 'person', role: 'Owner' },
  { id: 'planner', name: 'Planner', role: 'Splits the work', mark: [0, 0, 0, 1, 1, 1, 1, 1, 1] },
  { id: 'researcher', name: 'Researcher', role: 'Finds causes', mark: [1, 1, 1, 1, 0, 1, 1, 1, 1] },
  { id: 'coder', name: 'Coder', role: 'Writes code', mark: [1, 0, 1, 0, 1, 0, 1, 0, 1] },
  { id: 'tester', name: 'Tester', role: 'Runs the tests', mark: [1, 1, 1, 1, 1, 1, 1, 1, 1] },
  { id: 'writer', name: 'Writer', role: 'Docs & changelog', color: 'rgb(238 62 158 / 0.85)', mark: [1, 1, 1, 0, 0, 0, 1, 1, 1] },
  { id: 'vercel', name: 'Vercel', kind: 'tool', role: 'Deploys', logo: 'i-simple-icons-vercel' },
]

export const SAMPLE_TASKS: ArhTask[] = [
  { id: 'start', lane: 'you', title: 'Ship the billing fix', kind: 'start', after: [], output: 'The request', at: '14:02:10' },
  { id: 'plan', lane: 'planner', title: 'Split into tasks', duration: '14s', detail: 'Find why invoice totals are off by a cent and fix it, and tell customers in the changelog.', output: '2 tasks', at: '14:02:12' },
  { id: 'trace', lane: 'researcher', title: 'Trace the rounding bug', after: ['plan'], duration: '1m 14s', detail: 'Totals round every line, then add them up – 0.5 cents per line drift into the total.', output: 'Root cause', at: '14:02:26' },
  { id: 'fix', lane: 'coder', title: 'Fix invoice rounding', after: ['trace'], duration: '1m 22s', detail: 'Rounds once per invoice instead of per line – 3 files changed, PR #482.', output: 'Patch', at: '14:03:40' },
  { id: 'test', lane: 'tester', title: 'Run the test suite', after: ['fix'], detail: '2 of 312 failed – tax_rounding_spec still expects the old, drifting totals.', output: '2 failing tests', at: '14:05:02' },
  { id: 'update', lane: 'coder', title: 'Update the old tests', after: ['test'], duration: '43s', detail: 'The two specs now expect the exact totals – PR #482 updated.', output: 'Patch v2', at: '14:05:31' },
  { id: 'rerun', lane: 'tester', title: 'Rerun the tests', after: ['update'], duration: '1m 02s', detail: '312 of 312 passed in 1m 02s.', output: '312 passed · PR #482', at: '14:06:14' },
  { id: 'docs', lane: 'writer', title: 'Draft the changelog', after: ['plan'], duration: '38s', detail: '“Invoice totals now match your line items to the cent.”', output: 'Changelog draft', at: '14:02:26' },
  { id: 'approve', lane: 'you', title: 'Approve deploy', kind: 'gate', after: ['rerun', 'docs'], duration: '4s', detail: 'PR #482 and the changelog are ready to go out together.', output: 'Go-ahead', at: '14:07:16' },
  { id: 'publish', lane: 'writer', title: 'Publish the changelog', after: ['approve'], duration: '6s', detail: 'Live on the help center and in the in-app What\'s new.', output: 'Changelog live', at: '14:07:20' },
  { id: 'deploy', lane: 'vercel', title: 'Deploy to production', after: ['approve'], duration: '1m 12s', detail: 'billing-web · production · build 1m 12s', output: 'Live on billing-web', at: '14:07:20' },
  { id: 'end', lane: 'you', title: 'Shipped', kind: 'end', after: ['publish', 'deploy'], at: '14:08:32' },
]

const D = (...ids: string[]) => ['start', 'plan', ...ids]

export const SAMPLE_STEPS: ArhStep[] = [
  { done: ['start'], active: ['plan'], ms: 1600 },
  { done: D(), active: ['trace', 'docs'], ms: 1600 },
  { done: D('docs'), active: ['trace'], ms: 1800 },
  { done: D('docs', 'trace'), active: ['fix'], ms: 2400 },
  { done: D('docs', 'trace', 'fix'), active: ['test'], ms: 2200 },
  { done: D('docs', 'trace', 'fix'), active: [], failed: ['test'], ms: 1800 },
  { done: D('docs', 'trace', 'fix'), active: ['update'], failed: ['test'], ms: 2200 },
  { done: D('docs', 'trace', 'fix', 'update'), active: ['rerun'], failed: ['test'], ms: 2400 },
  { done: D('docs', 'trace', 'fix', 'update', 'rerun'), active: [], waiting: ['approve'], failed: ['test'] },
  { done: D('docs', 'trace', 'fix', 'update', 'rerun', 'approve'), active: ['publish', 'deploy'], failed: ['test'], ms: 1800 },
  { done: D('docs', 'trace', 'fix', 'update', 'rerun', 'approve', 'publish'), active: ['deploy'], failed: ['test'], ms: 2400 },
  { done: D('docs', 'trace', 'fix', 'update', 'rerun', 'approve', 'publish', 'deploy', 'end'), active: [], failed: ['test'] },
]
