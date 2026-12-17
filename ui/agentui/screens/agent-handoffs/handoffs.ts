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
  { id: 'plan', lane: 'planner', title: 'Split into tasks', duration: '14s', detail: 'Two tracks: find and fix the rounding bug, and write the changelog.', output: '2 tasks', at: '14:02:12' },
  { id: 'trace', lane: 'researcher', title: 'Trace the rounding bug', after: ['plan'], duration: '1m 04s', detail: 'Line items are rounded after tax, so totals drift by a cent.', output: 'The cause', at: '14:02:26' },
  { id: 'fix', lane: 'coder', title: 'Fix invoice rounding', after: ['trace'], duration: '1m 52s', detail: 'Rounds line items before tax, not after.', output: 'PR #482', at: '14:03:30' },
  { id: 'test', lane: 'tester', title: 'Run the test suite', after: ['fix'], duration: '2m 10s', detail: '3 old tests expect the old totals.', output: '3 failing tests', at: '14:05:22' },
  { id: 'update', lane: 'coder', title: 'Update the old tests', after: ['test'], duration: '48s', detail: 'The 3 tests now expect totals rounded per line.', output: 'Updated tests', at: '14:07:32' },
  { id: 'rerun', lane: 'tester', title: 'Rerun the tests', after: ['update'], duration: '2m 02s', detail: 'All 1,204 tests pass.', output: 'Green build', at: '14:08:20' },
  { id: 'docs', lane: 'writer', title: 'Draft the changelog', after: ['plan'], duration: '38s', detail: 'One entry for customers, one for the team.', output: 'Changelog draft', at: '14:02:26' },
  { id: 'approve', lane: 'you', title: 'Approve deploy', kind: 'gate', after: ['rerun', 'docs'], detail: 'Ships PR #482 to production.', output: 'Your go', at: '14:10:22' },
  { id: 'publish', lane: 'writer', title: 'Publish the changelog', after: ['approve'], duration: '12s', output: 'Changelog live', at: '14:10:40' },
  { id: 'deploy', lane: 'vercel', title: 'Deploy to production', after: ['approve'], duration: '31s', output: 'Production deploy', at: '14:10:40' },
  { id: 'end', lane: 'you', title: 'Shipped', kind: 'end', after: ['publish', 'deploy'], at: '14:11:11' },
]

const D = (n: number) => ['start', 'plan', 'trace', 'docs', 'fix', 'test', 'update', 'rerun', 'approve', 'publish', 'deploy'].slice(0, n)

export const SAMPLE_STEPS: ArhStep[] = [
  { done: D(1), active: ['plan'] },
  { done: D(2), active: ['trace', 'docs'] },
  { done: D(4), active: ['fix'] },
  { done: D(5), active: ['test'] },
  { done: D(6), active: ['update'] },
  { done: D(7), active: ['rerun'] },
  { done: D(8), active: [], waiting: ['approve'] },
  { done: D(9), active: ['publish', 'deploy'] },
  { done: [...D(11), 'end'], active: [] },
]
