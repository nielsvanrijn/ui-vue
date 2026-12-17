import type { ShellGroup, ShellNavItem } from '../app-shell/shell'

export type WfKind = 'trigger' | 'agent' | 'tool' | 'logic' | 'action'
export type WfPort = 'out' | 'yes' | 'no'

export interface WfPaletteItem {
  type: string
  label: string
  kind: WfKind
  /** Iconify name */
  icon: string
  /** Line on a new node's card */
  sub: string
  description: string
}
export interface WfPaletteGroup { id: string, label: string, items: WfPaletteItem[] }

export interface WfNode {
  id: string
  /** One of the palette's types */
  type: string
  title: string
  sub?: string
  /** Canvas pixels, top left of the card */
  x: number
  y: number
  /** What the settings panel edits; a trigger without `source` shows as not configured */
  config?: Record<string, any>
}
export interface WfEdge { id: string, from: string, port: WfPort, to: string }
export interface WfComment { id: string, x: number, y: number, text: string, author?: string }
export interface WfStepResult { ms?: number, credits?: number, error?: string }
export interface WfLabels { publish?: string }

export const NODE_W = 272
export const NODE_H = 110

export const KIND_LABEL: Record<WfKind, string> = { trigger: 'Trigger', agent: 'Agent', tool: 'Tool', logic: 'Logic', action: 'Action' }

export const NAV: ShellNavItem[] = [
  { label: 'Workflows', icon: 'i-hugeicons-workflow-square-01' },
  { label: 'Runs', icon: 'i-hugeicons-play-circle', count: 3 },
  { label: 'Templates', icon: 'i-hugeicons-layout-template' },
  { label: 'Integrations', icon: 'i-hugeicons-plug-01' },
  { label: 'Variables', icon: 'i-hugeicons-2nd-bracket' },
  { label: 'Data tables', icon: 'i-hugeicons-table-01' },
]
export const GROUPS: ShellGroup[] = [{
  label: 'Workspace',
  items: [
    { label: 'Knowledge', icon: 'i-hugeicons-book-02' },
    { label: 'Settings', icon: 'i-hugeicons-settings-01' },
  ],
}]

export const PALETTE: WfPaletteGroup[] = [
  { id: 'triggers', label: 'Triggers', items: [
    { type: 'signup', label: 'New signup', kind: 'trigger', icon: 'i-hugeicons-user-add-01', sub: 'When a user signs up', description: 'Starts a run when someone creates an account.' },
    { type: 'document', label: 'Document upload', kind: 'trigger', icon: 'i-hugeicons-cloud-upload', sub: 'When a file is uploaded', description: 'Starts a run when a file lands in a folder or a form.' },
    { type: 'schedule', label: 'Schedule', kind: 'trigger', icon: 'i-hugeicons-calendar-03', sub: 'Every day at 9:00', description: 'Starts a run at set times.' },
    { type: 'webhook', label: 'Webhook', kind: 'trigger', icon: 'i-hugeicons-webhook', sub: 'When its URL is called', description: 'Starts a run when another app calls its URL.' },
  ] },
  { id: 'tools', label: 'Tools', items: [
    { type: 'agent', label: 'AI Agent', kind: 'agent', icon: 'i-hugeicons-ai-brain-01', sub: 'Decides with a model', description: 'Reads the run\'s data and decides, writes or calls tools with a model.' },
    { type: 'http', label: 'HTTP request', kind: 'tool', icon: 'i-hugeicons-globe-02', sub: 'Calls an API', description: 'Calls any API and passes its answer on.' },
    { type: 'calc', label: 'Calculation', kind: 'tool', icon: 'i-hugeicons-calculator', sub: 'Works out a value', description: 'Works out a value from the run\'s data.' },
    { type: 'parser', label: 'File parser', kind: 'tool', icon: 'i-hugeicons-file-script', sub: 'Reads a file into fields', description: 'Turns a PDF, sheet or document into fields.' },
    { type: 'validate', label: 'Validation', kind: 'tool', icon: 'i-hugeicons-checkmark-badge-01', sub: 'Checks the data', description: 'Checks the data against rules and stops bad input.' },
  ] },
  { id: 'logic', label: 'Logic', items: [
    { type: 'branch', label: 'Branch', kind: 'logic', icon: 'i-hugeicons-git-branch', sub: 'Splits by a condition', description: 'Sends the run one way or the other, by a condition.' },
    { type: 'merge', label: 'Merge', kind: 'logic', icon: 'i-hugeicons-git-merge', sub: 'Joins paths', description: 'Waits for several paths and joins their data.' },
    { type: 'wait', label: 'Wait', kind: 'logic', icon: 'i-hugeicons-hourglass', sub: 'Pauses for 1 hour', description: 'Pauses the run for a while, or until a set time.' },
    { type: 'loop', label: 'Loop', kind: 'logic', icon: 'i-hugeicons-repeat', sub: 'For every item', description: 'Runs the next steps once for every item in a list.' },
  ] },
  { id: 'actions', label: 'Actions', items: [
    { type: 'database', label: 'Database', kind: 'action', icon: 'i-hugeicons-database', sub: 'Writes a record', description: 'Creates or updates a record in one of your data tables.' },
    { type: 'notify', label: 'Notification', kind: 'action', icon: 'i-hugeicons-notification-03', sub: 'Posts a message', description: 'Posts a message to a channel or a person.' },
    { type: 'email', label: 'Send email', kind: 'action', icon: 'i-hugeicons-mail-01', sub: 'Sends a template', description: 'Sends an email from one of your templates.' },
    { type: 'webhook-call', label: 'Webhook call', kind: 'action', icon: 'i-hugeicons-link-01', sub: 'Sends the data on', description: 'Sends the run\'s data to a webhook URL, then ends the run.' },
    { type: 'end', label: 'End', kind: 'action', icon: 'i-hugeicons-stop-circle', sub: 'Ends the run', description: 'Ends the run here.' },
  ] },
]

/** What a fresh node of each type starts with */
export const DEFAULT_CONFIG: Record<string, Record<string, any>> = {
  signup: { source: 'Sign-up form', event: 'auth.user_created', active: true },
  document: { source: '', files: 'specific', extensions: ['.pdf', '.docx'], active: true },
  schedule: { source: 'Every day at 9:00', cron: '0 9 * * *', active: true },
  webhook: { source: 'Webhook URL', url: 'hooks.acme.dev/w/8f2k41', active: true },
  agent: { model: 'Auto', instructions: '', tools: [] },
  http: { method: 'GET', url: '' },
  calc: { formula: 'seats * 12' },
  parser: { format: 'PDF' },
  validate: { rule: 'email is valid' },
  branch: { field: 'customer.plan', op: 'equals', value: 'Pro' },
  merge: { mode: 'Wait for all' },
  wait: { duration: '1 hour' },
  loop: { list: 'items' },
  database: { table: 'customers', op: 'Insert' },
  notify: { channel: '#general', message: '' },
  email: { template: 'Welcome' },
  'webhook-call': { url: 'https://' },
  end: {},
}

export const SAMPLE_NODES: WfNode[] = [
  { id: 'n1', type: 'signup', title: 'New signup', sub: 'When a user signs up', x: 0, y: 0, config: { source: 'Sign-up form', event: 'auth.user_created', active: true } },
  { id: 'n2', type: 'document', title: 'Document upload', x: 330, y: 0, config: { source: '', files: 'specific', extensions: ['.pdf', '.docx'], active: true } },
  { id: 'n3', type: 'agent', title: 'Classify customer', sub: 'Classifies plan and size', x: 0, y: 150, config: { model: 'Auto', instructions: 'Read the signup and the company domain. Decide the segment – Startup, Mid-market or Enterprise – and say why in one line.', tools: ['CRM lookup', 'Web search'] } },
  { id: 'n4', type: 'http', title: 'Enrich company', sub: 'Looks the company up by its domain', x: 0, y: 300, config: { method: 'GET', url: 'https://api.clearbit.com/v2/companies/find?domain={{user.domain}}', fields: 3 } },
  { id: 'n5', type: 'branch', title: 'Branch', sub: 'plan = Pro', x: 0, y: 450, config: { field: 'customer.plan', op: 'equals', value: 'Pro' } },
  { id: 'n6', type: 'notify', title: 'Notify team', sub: '#sales on Slack', x: -160, y: 600, config: { channel: '#sales', message: 'New Pro signup: {{user.name}} from {{company.name}}' } },
  { id: 'n7', type: 'database', title: 'Create record', sub: 'Adds the customer', x: 160, y: 600, config: { table: 'customers', op: 'Insert' } },
]
export const SAMPLE_EDGES: WfEdge[] = [
  { id: 'e1', from: 'n1', port: 'out', to: 'n3' },
  { id: 'e2', from: 'n3', port: 'out', to: 'n4' },
  { id: 'e3', from: 'n4', port: 'out', to: 'n5' },
  { id: 'e4', from: 'n5', port: 'yes', to: 'n6' },
  { id: 'e5', from: 'n5', port: 'no', to: 'n7' },
]
export const SAMPLE_RESULTS: Record<string, WfStepResult> = {
  n1: { ms: 11, credits: 0.1 },
  n3: { ms: 1420, credits: 2.4 },
  n4: { ms: 318, credits: 0.5 },
  n5: { ms: 2, credits: 0 },
  n6: { ms: 204, credits: 0.2 },
  n7: { ms: 96, credits: 0.1 },
}
export const SAMPLE_PAYLOAD = {
  user: { id: 'usr_8f2k41', name: 'Ada Brooks', email: 'ada@brightline.io', domain: 'brightline.io' },
  customer: { plan: 'Pro', seats: 12 },
  signed_up_at: '2026-11-05T09:41:12.084Z',
}

export const SELECT_OPTIONS: Record<string, string[]> = {
  signupSource: ['Sign-up form', 'Invite accepted', 'SSO login'],
  documentSource: ['Upload form', 'Shared folder', 'Email inbox'],
  scheduleSource: ['Every hour', 'Every day at 9:00', 'Every Monday at 9:00'],
  model: ['Auto', 'Fast', 'Reasoning'],
  method: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  table: ['customers', 'companies', 'signups'],
  op: ['Insert', 'Update', 'Upsert'],
  field: ['customer.plan', 'customer.seats', 'user.domain'],
  operator: ['equals', 'not equals', 'contains'],
}
export const AGENT_TOOLS = ['CRM lookup', 'Web search', 'Send email', 'Calculator']
export const FILE_TYPES = ['.pdf', '.doc', '.docx', '.txt', '.rtf', '.odt', '.csv', '.xls', '.xlsx', '.png', '.jpg', '.svg', '.json', '.xml', '.zip', '.eml']

export function paletteItem(palette: WfPaletteGroup[], type: string): WfPaletteItem {
  for (const g of palette) for (const i of g.items) if (i.type === type) return i
  return { type, label: type, kind: 'action', icon: 'i-hugeicons-circle', sub: '', description: '' }
}

export function isConfigured(n: WfNode) {
  return paletteItem(PALETTE, n.type).kind !== 'trigger' || !!n.config?.source
}

/** Output ports of a node: a branch has Yes and No */
export function portsOf(n: WfNode): WfPort[] {
  if (n.type === 'branch') return ['yes', 'no']
  if (n.type === 'end' || n.type === 'webhook-call') return []
  return ['out']
}
export function portX(port: WfPort) {
  return port === 'yes' ? 80 : port === 'no' ? 192 : NODE_W / 2
}

/** The curve from an output to an input */
function controls(x1: number, y1: number, x2: number, y2: number) {
  const c = Math.max(28, Math.abs(y2 - y1) * 0.4)
  return [[x1, y1], [x1, y1 + c], [x2, y2 - c], [x2, y2]] as const
}
export function edgePath(x1: number, y1: number, x2: number, y2: number) {
  const p = controls(x1, y1, x2, y2)
  return `M${x1} ${y1} C${p[1][0]} ${p[1][1]} ${p[2][0]} ${p[2][1]} ${x2} ${y2}`
}
/** A point on that curve (t 0–1), for the Yes / No tags */
export function edgePoint(x1: number, y1: number, x2: number, y2: number, t: number) {
  const p = controls(x1, y1, x2, y2)
  const u = 1 - t
  const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
  return { x: k.reduce((s, w, i) => s + w * p[i]![0], 0), y: k.reduce((s, w, i) => s + w * p[i]![1], 0) }
}

/** 11ms · 1.42s · 2m 05s · 1h 02m */
export function duration(ms: number) {
  if (ms < 1000) return `${Math.round(ms)}ms`
  const s = ms / 1000
  if (s < 60) return `${s.toFixed(2)}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${String(Math.floor(s % 60)).padStart(2, '0')}s`
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}
export function credits(n: number) {
  return `${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} credits`
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'node'

const SAMPLE_OUT: Record<string, [string, Record<string, unknown>]> = {
  signup: ['signup', { user: SAMPLE_PAYLOAD.user }],
  document: ['document_upload', { file: { name: 'contract.pdf', size: 184_220 } }],
  schedule: ['schedule', { fired_at: '2026-11-05T09:00:00.000Z' }],
  webhook: ['webhook', { body: {} }],
  agent: ['agent', { segment: 'Mid-market', confidence: 0.92 }],
  http: ['http', { status: 200, company: { name: 'Brightline', employees: 140 } }],
  calc: ['calculation', { value: 144 }],
  parser: ['file_parser', { fields: 12 }],
  validate: ['validation', { valid: true }],
  branch: ['branch', { matched: 'yes' }],
  merge: ['merge', { paths: 2 }],
  wait: ['wait', { resumed_at: '2026-11-05T10:41:12.084Z' }],
  loop: ['loop', { items: 3 }],
  database: ['database', { record_id: 'cus_31a9' }],
  notify: ['notify', { delivered: true }],
  email: ['email', { sent: true }],
  'webhook-call': ['webhook_call', { status: 202 }],
  end: ['end', {}],
}
/** Example output of a node, as the settings show it */
export function outputSchema(n: WfNode) {
  const [type, rest] = SAMPLE_OUT[n.type] ?? ['step', {}]
  return JSON.stringify({ [slug(n.title)]: { type, executed_at: '2026-11-05T09:41:12.084Z', node_id: `${n.id}-4f7a-97d3-7fd05d7ea6b6`, ...rest } }, null, 2)
}

/** What a node's card shows: the chip, the line under the title and the grey well */
export interface CardFace {
  chip: { text: string, tone?: 'warn' | 'muted' }
  line: string
  warn?: boolean
  mono?: string
  tags?: { label: string, model?: boolean }[]
  files?: string[]
}
export function cardFace(n: WfNode, title: (id: string) => string, edges: WfEdge[]): CardFace {
  const c = n.config ?? {}
  const item = paletteItem(PALETTE, n.type)
  const line = n.sub ?? item.sub
  if (item.kind === 'trigger') {
    const files = n.type === 'document' ? (c.files === 'all' ? ['All files'] : c.extensions ?? []) : undefined
    if (!c.source) return { chip: { text: 'Not configured', tone: 'warn' }, line: 'Choose where events come from', warn: true, files, mono: files ? undefined : '' }
    const chip = { text: c.active === false ? 'Paused' : 'Ready' }
    if (files) return { chip, line, files }
    const mono = n.type === 'signup' ? `${c.event ?? 'auth.user_created'} · ${c.source}` : n.type === 'schedule' ? `${c.cron ?? ''} · ${c.source}` : c.url ?? c.source
    return { chip, line, mono }
  }
  switch (n.type) {
    case 'agent': {
      const tools: string[] = c.tools ?? []
      return { chip: { text: `${tools.length} tool${tools.length === 1 ? '' : 's'}` }, line, tags: [{ label: c.model ?? 'Auto', model: true }, ...tools.map(label => ({ label }))] }
    }
    case 'http': {
      const url = String(c.url ?? '').replace(/^https?:\/\//, '')
      return { chip: { text: c.method ?? 'GET' }, line, mono: url ? `${c.method ?? 'GET'} ${url}${c.fields ? ` · ${c.fields} fields` : ''}` : 'No URL yet' }
    }
    case 'branch': {
      const to = (p: WfPort) => { const e = edges.find(x => x.from === n.id && x.port === p); return e ? title(e.to) : '—' }
      const field = String(c.field ?? '').split('.').pop()
      return { chip: { text: '2 paths' }, line: n.sub ?? `${field} = ${c.value ?? ''}`, mono: `Yes → ${to('yes')} · No → ${to('no')}` }
    }
    case 'notify': return { chip: { text: 'Ready' }, line, mono: c.message || 'No message yet' }
    case 'database': return { chip: { text: 'Ready' }, line, mono: `${c.table ?? 'table'} · ${String(c.op ?? 'insert').toLowerCase()}` }
    case 'wait': return { chip: { text: 'Ready' }, line, mono: `for ${c.duration ?? '1 hour'}` }
    case 'calc': return { chip: { text: 'Ready' }, line, mono: c.formula }
    case 'validate': return { chip: { text: 'Ready' }, line, mono: c.rule }
    case 'email': return { chip: { text: 'Ready' }, line, mono: `template · ${c.template ?? ''}` }
    default: return { chip: { text: 'Ready' }, line, mono: item.label.toLowerCase() }
  }
}
