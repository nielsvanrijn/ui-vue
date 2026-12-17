export type ArlStatus = 'canary' | 'paused' | 'live' | 'rolled-back' | 'retired'

export interface ArlAgent {
  id: string
  name: string
  color: string
}

export interface ArlChange {
  kind: 'model' | 'prompt' | 'tool' | 'setting'
  label: string
  /** What it was – shown struck through */
  from?: string
  to: string
  /** Shown as code, e.g. a tool's name */
  code?: boolean
}

export interface ArlDiffLine {
  type: 'same' | 'add' | 'remove'
  text: string
}

export interface ArlRelease {
  id: string
  version: string
  summary: string
  author: string
  /** Epoch ms */
  at: number
  status: ArlStatus
  /** Share of the runs while it rolls out, 0–1 */
  share?: number
  changes?: ArlChange[]
  diff?: ArlDiffLine[]
  /** Rollout steps reached – share and when */
  steps?: { share: number, at: number }[]
  /** Why it was rolled back */
  reason?: string
}

export interface ArlMetric {
  id: string
  label: string
  unit: '%' | 's' | '$' | ''
  stable: number
  canary: number
  /** Which way is better */
  better: 'up' | 'down'
  /** The canary has to stay on the right side of this */
  gate?: number
}

export const STATUS_LABEL: Record<ArlStatus, string> = {
  'canary': 'Rolling out',
  'paused': 'Paused',
  'live': 'Live',
  'rolled-back': 'Rolled back',
  'retired': 'Retired',
}

export const CHANGE_ICON: Record<ArlChange['kind'], string> = {
  model: 'i-hugeicons-settings-02',
  prompt: 'i-hugeicons-file-edit',
  tool: 'i-hugeicons-wrench-01',
  setting: 'i-hugeicons-sliders-horizontal',
}

export function pct(share: number) {
  return share >= 1 ? 'Everyone' : `${Math.round(share * 100)} %`
}

export function formatValue(m: Pick<ArlMetric, 'unit'>, v: number) {
  if (m.unit === '%') return `${v.toFixed(1)} %`
  if (m.unit === 's') return `${v.toFixed(1)}s`
  if (m.unit === '$') return `$${v.toFixed(3)}`
  return Math.round(v).toLocaleString('en-US')
}

/** Percent metrics change in points, the rest relative to the live version */
export function change(m: ArlMetric, canary: number) {
  const d = m.unit === '%' ? canary - m.stable : m.stable ? ((canary - m.stable) / m.stable) * 100 : 0
  const sign = d > 0.05 ? '+' : d < -0.05 ? '−' : '±'
  const text = `${sign}${Math.abs(d).toFixed(1)} ${m.unit === '%' ? 'pts' : '%'}`
  const good = m.better === 'up' ? d >= 0 : d <= 0
  return { text, tone: Math.abs(d) < 0.05 ? 'flat' : good ? 'good' : 'bad' }
}

export function passes(m: ArlMetric, canary: number) {
  if (m.gate == null) return true
  return m.better === 'up' ? canary >= m.gate : canary <= m.gate
}

export function gateLabel(m: ArlMetric) {
  if (m.gate == null) return '—'
  return `${m.better === 'up' ? '≥' : '≤'} ${formatValue(m, m.gate)}`
}

export function ago(ms: number, now: number) {
  const d = Math.max(0, now - ms)
  const m = Math.floor(d / 60_000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

const HOUR = 3_600_000
const DAY = 24 * HOUR

export const SAMPLE_AGENT: ArlAgent = { id: 'support', name: 'Support agent', color: '#0190fe' }

export function sampleReleases(now: number): ArlRelease[] {
  return [
    {
      id: 'r15', version: 'v15', summary: 'Shorter answers, a newer model and an order lookup before every answer', author: 'Maya Chen', at: now - 3 * HOUR, status: 'canary', share: 0.05,
      changes: [
        { kind: 'model', label: 'Model', from: 'Claude Sonnet 5', to: 'Claude Sonnet 5.5' },
        { kind: 'prompt', label: 'Prompt', to: 'Answers in at most four sentences' },
        { kind: 'tool', label: 'New tool', to: 'orders.lookup', code: true },
      ],
      diff: [
        { type: 'same', text: 'You are the support agent for Northwind.' },
        { type: 'remove', text: 'Answer as completely as you can.' },
        { type: 'add', text: 'Answer in at most four sentences. Offer details on request.' },
        { type: 'same', text: 'Never promise a delivery date.' },
        { type: 'add', text: 'Look the order up before you answer anything about it.' },
      ],
      steps: [{ share: 0.05, at: now - 3 * HOUR }],
    },
    {
      id: 'r14', version: 'v14', summary: 'Clearer refund wording, and a person takes over after two failed answers', author: 'Leo Park', at: now - 2 * DAY, status: 'live',
      changes: [
        { kind: 'prompt', label: 'Prompt', to: 'Refunds explained in plain words' },
        { kind: 'setting', label: 'Handover', from: 'After three failed answers', to: 'After two failed answers' },
      ],
      diff: [
        { type: 'same', text: 'You are the support agent for Northwind.' },
        { type: 'remove', text: 'Explain the refund policy when asked.' },
        { type: 'add', text: 'Explain refunds in plain words: what, how much and when.' },
        { type: 'add', text: 'After two failed answers, hand the chat to a person.' },
      ],
      steps: [{ share: 0.05, at: now - 2 * DAY }, { share: 0.25, at: now - 2 * DAY + 2 * HOUR }, { share: 0.5, at: now - 2 * DAY + 5 * HOUR }, { share: 1, at: now - 2 * DAY + 9 * HOUR }],
    },
    {
      id: 'r13', version: 'v13', summary: 'Lower temperature for steadier answers', author: 'Maya Chen', at: now - 5 * DAY, status: 'rolled-back',
      changes: [{ kind: 'setting', label: 'Temperature', from: '0.7', to: '0.2' }],
      steps: [{ share: 0.05, at: now - 5 * DAY }, { share: 0.25, at: now - 5 * DAY + 3 * HOUR }],
      reason: 'Thumbs down rose to 6.1 % at 25 % – past the 5.0 % gate',
    },
    { id: 'r12', version: 'v12', summary: 'Answers in German, French and Spanish', author: 'Sam Rivera', at: now - 9 * DAY, status: 'retired', changes: [{ kind: 'prompt', label: 'Prompt', to: 'Answers in the customer\'s language' }], steps: [{ share: 0.05, at: now - 9 * DAY }, { share: 0.25, at: now - 9 * DAY + 2 * HOUR }, { share: 0.5, at: now - 9 * DAY + 4 * HOUR }, { share: 1, at: now - 9 * DAY + 8 * HOUR }] },
    { id: 'r11', version: 'v11', summary: 'Order status straight from the shop', author: 'Leo Park', at: now - 14 * DAY, status: 'retired', changes: [{ kind: 'tool', label: 'New tool', to: 'shop.order_status', code: true }], steps: [{ share: 0.05, at: now - 14 * DAY }, { share: 0.5, at: now - 14 * DAY + 3 * HOUR }, { share: 1, at: now - 14 * DAY + 6 * HOUR }] },
    { id: 'r10', version: 'v10', summary: 'First release – triage and answers from the help center', author: 'Sam Rivera', at: now - 21 * DAY, status: 'retired', changes: [{ kind: 'model', label: 'Model', to: 'Claude Sonnet 5' }], steps: [{ share: 1, at: now - 21 * DAY }] },
  ]
}

export const SAMPLE_METRICS: ArlMetric[] = [
  { id: 'success', label: 'Success rate', unit: '%', stable: 94.1, canary: 96.4, better: 'up', gate: 93 },
  { id: 'thumbs', label: 'Thumbs down', unit: '%', stable: 3.2, canary: 2.0, better: 'down', gate: 5 },
  { id: 'latency', label: 'Latency, p95', unit: 's', stable: 6.8, canary: 4.8, better: 'down', gate: 8 },
  { id: 'cost', label: 'Cost per run', unit: '$', stable: 0.042, canary: 0.047, better: 'down', gate: 0.06 },
  { id: 'catches', label: 'Guardrail catches', unit: '%', stable: 1.9, canary: 1.4, better: 'down' },
]

/** How far a metric's sample wanders while its runs are few */
export const SPREAD: Record<ArlMetric['unit'], number> = { '%': 0.5, 's': 0.25, '$': 0.002, '': 0 }
