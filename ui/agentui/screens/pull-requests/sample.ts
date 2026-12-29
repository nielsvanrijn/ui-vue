import { man32, man75, woman10, woman44, woman68 } from '../../portraits'
import type { PrPerson, PullRequest } from './pulls'

export const SAMPLE_PEOPLE: PrPerson[] = [
  { id: 'you', name: 'Alex Morgan' },
  { id: 'noor', name: 'Noor Haddad', avatar: woman44 },
  { id: 'tomas', name: 'Tomas Lind', avatar: man32 },
  { id: 'ines', name: 'Ines Duarte', avatar: woman68 },
  { id: 'jun', name: 'Jun Okada', avatar: man75 },
  { id: 'ruth', name: 'Ruth Adler', avatar: woman10 },
  { id: 'fern', name: 'Fern', agent: true, color: '#d97757' },
  { id: 'pico', name: 'Pico', agent: true, color: '#0190fe' },
]

const done = { passed: 6, total: 6 }

export const SAMPLE: PullRequest[] = [
  { id: 'p340', number: 340, title: 'Email guests a day before their session', state: 'open', author: 'fern', branch: 'reminders-email', base: 'reminders', label: 'feature', checks: { passed: 3, total: 6 }, additions: 152, deletions: 6, updated: '3m' },
  { id: 'p337', number: 337, title: 'Reminders for upcoming sessions', state: 'open', author: 'fern', branch: 'reminders', label: 'feature', checks: done, reviewers: ['jun', 'you'], additions: 388, deletions: 41, updated: '12m' },
  { id: 'p338', number: 338, title: 'Calendar sync on the new events client', state: 'draft', author: 'tomas', branch: 'calendar-sync', base: 'events-client', label: 'refactor', additions: 226, deletions: 171, updated: '25m' },
  { id: 'p336', number: 336, title: 'Show times in the room\'s own time zone', state: 'open', author: 'pico', branch: 'room-time-zone', base: 'events-client', label: 'bug', checks: { passed: 5, total: 6, failed: 1 }, reviewers: [{ id: 'tomas', verdict: 'changes' }], additions: 44, deletions: 15, updated: '38m' },
  { id: 'p334', number: 334, title: 'Move every calendar call into one events client', state: 'open', author: 'tomas', branch: 'events-client', label: 'refactor', checks: done, reviewers: [{ id: 'ines', verdict: 'approved' }, { id: 'jun', verdict: 'approved' }], additions: 571, deletions: 534, updated: '1h' },
  { id: 'p335', number: 335, title: 'Keep the open week when a filter changes', state: 'open', author: 'noor', branch: 'keep-week', label: 'bug', checks: done, reviewers: [{ id: 'ruth', verdict: 'approved' }], additions: 19, deletions: 8, updated: '2h' },
  { id: 'p333', number: 333, title: 'Room photos load as you scroll', state: 'open', author: 'ines', branch: 'lazy-photos', label: 'feature', checks: done, reviewers: ['you', 'noor'], additions: 88, deletions: 37, updated: '3h' },
  { id: 'p331', number: 331, title: 'Bump Vue to 3.6 and Vite to 8', state: 'open', author: 'pico', branch: 'bump-vue', label: 'deps', checks: done, reviewers: [{ id: 'ruth', verdict: 'approved' }], additions: 52, deletions: 49, updated: '5h' },
  { id: 'p329', number: 329, title: 'Quick search: jump to any room', state: 'draft', author: 'ruth', branch: 'quick-search', label: 'feature', additions: 274, deletions: 22, updated: '1d' },
  { id: 'p327', number: 327, title: 'Retry failed payouts overnight', state: 'open', author: 'jun', branch: 'retry-payouts', label: 'feature', checks: done, reviewers: ['you'], additions: 127, deletions: 16, updated: '1d' },
  { id: 'p332', number: 332, title: 'Welcome email in the new layout', state: 'merged', author: 'fern', branch: 'welcome-email', base: 'invite-link', label: 'feature', checks: done, reviewers: [{ id: 'noor', verdict: 'approved' }], additions: 111, deletions: 18, updated: '4h' },
  { id: 'p330', number: 330, title: 'Invite teammates with a link', state: 'merged', author: 'noor', branch: 'invite-link', label: 'feature', checks: done, reviewers: [{ id: 'tomas', verdict: 'approved' }], additions: 263, deletions: 29, updated: '4h' },
  { id: 'p328', number: 328, title: 'Fix the flaky payout test', state: 'merged', author: 'pico', branch: 'flaky-payout', label: 'bug', checks: done, reviewers: [{ id: 'jun', verdict: 'approved' }], additions: 14, deletions: 27, updated: '20h' },
  { id: 'p326', number: 326, title: 'One settings page for every room', state: 'merged', author: 'ines', branch: 'room-settings', label: 'feature', checks: done, reviewers: [{ id: 'you', verdict: 'approved' }], additions: 318, deletions: 204, updated: '1d' },
  { id: 'p324', number: 324, title: 'Try a canvas week view', state: 'closed', author: 'jun', branch: 'canvas-week', label: 'spike', checks: { passed: 2, total: 6, failed: 4 }, additions: 846, deletions: 32, updated: '3d' },
  { id: 'p321', number: 321, title: 'Inline icons in the email builder', state: 'closed', author: 'fern', branch: 'inline-icons', label: 'feature', checks: done, reviewers: ['noor'], additions: 139, deletions: 61, updated: '5d' },
]

/** Opened while you look, on top of the newest stack */
export const NEXT: PullRequest = { id: 'p342', number: 342, title: 'Let hosts pick when reminders go out', state: 'open', author: 'pico', branch: 'reminder-times', base: 'reminders-email', label: 'feature', checks: { passed: 0, total: 6 }, additions: 93, deletions: 5, updated: 'now' }

type Step = (list: PullRequest[]) => PullRequest[]
const set = (id: string, patch: Partial<PullRequest>): Step => list => list.map(p => (p.id === id ? { ...p, ...patch } : p))
const checks = (id: string, passed: number) => set(id, { checks: { passed, total: 6 } })

/** What happens in the sample, in ms after it shows */
export const PLAY: [number, Step][] = [
  [1000, checks('p340', 4)],
  [1950, checks('p340', 5)],
  [2900, set('p340', { checks: done, updated: 'now' })],
  [4800, list => [NEXT, ...list]],
  [5900, checks('p342', 1)],
  [6300, checks('p342', 2)],
  [6700, checks('p342', 3)],
  [7100, checks('p342', 4)],
  [8000, checks('p342', 5)],
  [8900, checks('p342', 6)],
  [9900, set('p342', { reviewers: ['you'] })],
]
