import type { RoadmapLane } from '../../agents/agent-roadmap/roadmap'

const analyst = { id: 'analyst', name: 'Analyst', color: '#f28a2e' }
const triage = { id: 'triage', name: 'Triage', color: '#0190fe' }
const billing = { id: 'billing', name: 'Billing', color: '#13b3a0' }
const librarian = { id: 'librarian', name: 'Librarian', color: '#a651f0' }
const migrator = { id: 'migrator', name: 'Migrator', color: '#0190fe' }
const indexer = { id: 'indexer', name: 'Indexer', color: '#13b3a0' }
const writer = { id: 'writer', name: 'Writer', color: '#a651f0' }
const reviewer = { id: 'reviewer', name: 'Reviewer', color: '#ee3e9e' }
const curator = { id: 'curator', name: 'Curator', color: '#13b3a0' }
const support = { id: 'support', name: 'Support', color: '#0190fe' }
const guard = { id: 'guard', name: 'Guard', color: '#5fc88a' }
const planner = { id: 'planner', name: 'Planner', color: '#ee3e9e' }

const SHEETS = 'i-selfhst-google-sheets'
const STRIPE = 'i-selfhst-stripe'
const SLACK = 'i-logos-slack-icon'
const GITHUB = 'i-simple-icons-github'
// One-colour brand logos keep their colour
const INK = 'var(--as-strong)'
const HUBSPOT = '#ff7a59'

export const SAMPLE_LANES: RoadmapLane[] = [
  { id: 'sheets', name: 'Clean up 38 sales sheets', icon: SHEETS, agent: analyst, start: '2026-05-25', target: '2026-05-27', progress: 1 },
  { id: 'tickets', name: 'Tag 18,000 support tickets', icon: 'i-hugeicons-tag-01', agent: triage, start: '2026-05-26', target: '2026-05-29', progress: 1, milestones: [{ date: '2026-05-27', label: 'First 5,000 tagged', done: true }] },
  { id: 'invoices', name: 'Import 6,840 invoices into Stripe', icon: STRIPE, agent: billing, start: '2026-05-28', target: '2026-06-02', projected: '2026-06-04', progress: 1, health: 'done', after: 'tickets' },
  { id: 'wiki', name: 'Sync 2,310 Slack threads into the wiki', icon: SLACK, agent: librarian, start: '2026-06-01', target: '2026-06-04', progress: 1, after: 'invoices' },
  { id: 'churn-may', name: 'Churn analysis for May', icon: STRIPE, agent: analyst, start: '2026-06-01', target: '2026-06-05', progress: 1 },
  {
    id: 'node22',
    name: 'Migrate 1,284 repos to Node 22',
    icon: GITHUB, iconColor: INK,
    agent: migrator,
    start: '2026-06-01',
    target: '2026-06-10',
    projected: '2026-06-16',
    progress: 0.78,
    progressLabel: '1,002 of 1,284 repos',
    status: 'Repo 1,003 – fixing 2 failing tests',
    working: true,
    milestones: [{ date: '2026-06-05', label: 'First 500 repos', done: true }],
  },
  { id: 'embed', name: 'Backfill 11.8M product embeddings', icon: 'i-hugeicons-layers-01', agent: indexer, start: '2026-06-08', target: '2026-06-12', projected: '2026-06-13', progress: 0.12, progressLabel: '1.4M of 11.8M products', status: 'Batch 12 of 96 – rate limited', working: true, after: 'node22' },
  {
    id: 'translate',
    name: 'Translate the docs into 6 languages',
    icon: 'i-hugeicons-globe-02',
    agent: writer,
    start: '2026-06-03',
    target: '2026-06-15',
    progress: 0.64,
    progressLabel: '4 of 6 languages',
    status: 'Japanese – reviewing 18 of 42 pages',
    working: true,
    milestones: [{ date: '2026-06-06', label: 'Spanish live', done: true }, { date: '2026-06-12', label: 'German and French live' }],
  },
  { id: 'security', name: 'Security review of 340 pull requests', icon: GITHUB, iconColor: INK, agent: reviewer, start: '2026-06-05', target: '2026-06-11', progress: 0.55, progressLabel: '187 of 340 pull requests', needs: 'Approve 3 pull requests that touch payments' },
  { id: 'hubspot', name: 'Clean up 4,200 HubSpot contacts', icon: 'i-simple-icons-hubspot', iconColor: HUBSPOT, agent: curator, start: '2026-06-08', target: '2026-06-12', progress: 0.3, progressLabel: '1,260 of 4,200 contacts', working: true },
  { id: 'help', name: 'Answer questions in #help', icon: SLACK, agent: support, start: '2026-05-25', target: '2026-07-03', progress: 0.4, status: '14 questions today', working: true },
  { id: 'kpi', name: 'Daily KPI report for the leadership team', icon: SHEETS, agent: analyst, start: '2026-05-25', target: '2026-07-03', progress: 0.4, status: 'Next report at 8:00', working: true },
  { id: 'keys', name: 'Rotate API keys for 48 services', icon: 'i-hugeicons-key-01', agent: guard, start: '2026-06-12', target: '2026-06-15', progress: 0, after: 'security' },
  { id: 'release', name: 'Write the v4 release notes', icon: 'i-hugeicons-note-01', agent: writer, start: '2026-06-16', target: '2026-06-18', progress: 0, after: 'translate' },
  { id: 'branches', name: 'Archive 2,600 stale GitHub branches', icon: GITHUB, iconColor: INK, agent: migrator, start: '2026-06-17', target: '2026-06-19', progress: 0, after: 'node22' },
  { id: 'figma', name: 'Rename 860 Figma components', icon: 'i-logos-figma', agent: librarian, start: '2026-06-16', target: '2026-06-19', progress: 0 },
  { id: 'docs', name: 'Move the docs to the new site', icon: 'i-hugeicons-globe-02', agent: writer, start: '2026-06-22', target: '2026-06-30', progress: 0, after: 'translate' },
  { id: 'soc2', name: 'Collect SOC 2 evidence', icon: 'i-hugeicons-shield-01', agent: guard, start: '2026-06-22', target: '2026-07-01', progress: 0, after: 'keys' },
  { id: 'churn-q2', name: 'Churn analysis for Q2', icon: STRIPE, agent: analyst, start: '2026-06-22', target: '2026-06-26', progress: 0 },
  { id: 'summer', name: 'Summer emails to 48,000 contacts', icon: 'i-hugeicons-mail-01', agent: writer, start: '2026-06-24', target: '2026-06-26', progress: 0, after: 'hubspot' },
  { id: 'q3', name: 'Draft the Q3 roadmap', icon: 'i-hugeicons-note-01', agent: planner, start: '2026-06-29', target: '2026-07-02', progress: 0 },
]
