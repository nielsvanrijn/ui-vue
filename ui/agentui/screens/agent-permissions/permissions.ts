export type PermissionLevel = 'allow' | 'ask' | 'never'
export type PermissionKind = 'read' | 'write' | 'risky'
export type PermissionPreset = 'cautious' | 'balanced' | 'handsoff'

export interface PermissionApp {
  id: string
  name: string
  account?: string
  /** Iconify name of the app's logo, drawn on a white tile */
  logo?: string
  /** Background of a one-colour logo's tile; the logo is drawn white on it */
  tile?: string
  /** Iconify name for an app without a logo, shown in `color` */
  icon?: string
  color?: string
}

export interface PermissionRule {
  id: string
  /** Id of its app */
  app: string
  action: string
  detail?: string
  /** Iconify name */
  icon?: string
  level: PermissionLevel
  /** What Reset goes back to; the level it came in with by default */
  defaultLevel?: PermissionLevel
  kind?: PermissionKind
  /** A red line: never on its own, left alone by the presets */
  locked?: boolean
  /** On its own up to this amount, asks above */
  limit?: { value: number, unit: string }
  week?: { done?: number, asked?: number, blocked?: number }
  recent?: { what: string, outcome: 'done' | 'approved' | 'declined' | 'blocked', at: string }[]
}

export interface PermissionLabels {
  permissions?: string
  intro?: string
  autonomy?: string
  allow?: string
  ask?: string
  never?: string
  allowLong?: string
  askLong?: string
  neverLong?: string
  locked?: string
  lockedNote?: string
  cautious?: string
  balanced?: string
  handsoff?: string
  cautiousText?: string
  balancedText?: string
  handsoffText?: string
  apps?: string
  reads?: string
  changes?: string
  care?: string
  lately?: string
  mixed?: string
}

export const DEFAULT_LABELS: Required<PermissionLabels> = {
  permissions: 'Permissions',
  intro: 'What your agent – and every agent it starts – may do without asking you first',
  autonomy: 'How much it does on its own',
  allow: 'On its own',
  ask: 'Asks first',
  never: 'Never',
  allowLong: 'Does it on its own',
  askLong: 'Asks you before it does it',
  neverLong: 'Never does it',
  locked: 'Red lines',
  lockedNote: 'These always ask – or never happen – whatever you pick above',
  cautious: 'Careful',
  balanced: 'Balanced',
  handsoff: 'Hands-off',
  cautiousText: 'Reads on its own, asks before it changes anything',
  balancedText: 'Works on its own, asks before anything that needs care',
  handsoffText: 'Does everything on its own – except the red lines',
  apps: 'Apps',
  reads: 'Reads',
  changes: 'Changes',
  care: 'Needs care',
  lately: 'Lately',
  mixed: 'Mixed',
}

export const PRESETS: PermissionPreset[] = ['cautious', 'balanced', 'handsoff']
export const PRESET_ICON: Record<PermissionPreset, string> = {
  cautious: 'i-hugeicons-shield-01',
  balanced: 'i-hugeicons-balance-scale',
  handsoff: 'i-hugeicons-flash',
}
export const KIND_ICON: Record<PermissionKind, string> = {
  read: 'i-hugeicons-view',
  write: 'i-hugeicons-pencil-edit-02',
  risky: 'i-hugeicons-alert-02',
}

/** The level a preset gives a rule; red lines keep theirs */
export function presetLevel(rule: PermissionRule, preset: PermissionPreset): PermissionLevel {
  if (rule.locked) return rule.level
  const kind = rule.kind ?? 'write'
  if (preset === 'handsoff') return 'allow'
  if (kind === 'read') return 'allow'
  // Careful asks before changes and leaves what needs care alone; Balanced does changes and asks about the rest
  if (preset === 'cautious') return kind === 'risky' ? 'never' : 'ask'
  return kind === 'write' ? 'allow' : 'ask'
}

export const SAMPLE_APPS: PermissionApp[] = [
  { id: 'gmail', name: 'Gmail', account: 'alex@fieldwork.co', logo: 'i-logos-google-gmail' },
  { id: 'slack', name: 'Slack', account: 'Acme workspace', logo: 'i-logos-slack-icon' },
  { id: 'github', name: 'GitHub', account: 'fieldwork-labs', logo: 'i-simple-icons-github', tile: '#171717' },
  { id: 'drive', name: 'Google Drive', account: 'Shared drive · Clients', logo: 'i-logos-google-drive' },
  { id: 'stripe', name: 'Stripe', account: 'Fieldwork GmbH', logo: 'i-simple-icons-stripe', tile: '#635bff' },
  { id: 'calendar', name: 'Google Calendar', account: 'alex@fieldwork.co', logo: 'i-logos-google-calendar' },
  { id: 'web', name: 'Web', account: 'Browser', icon: 'i-hugeicons-globe-02', color: '#f06db5' },
]

export const SAMPLE_RULES: PermissionRule[] = [
  { id: 'gmail-read', app: 'gmail', action: 'Read email', icon: 'i-hugeicons-mail-01', kind: 'read', level: 'allow', week: { done: 212 } },
  { id: 'gmail-draft', app: 'gmail', action: 'Draft replies', icon: 'i-hugeicons-pencil-edit-02', kind: 'write', level: 'allow', week: { done: 38 } },
  { id: 'gmail-label', app: 'gmail', action: 'Label and archive', icon: 'i-hugeicons-tag-01', kind: 'write', level: 'allow', week: { done: 96 } },
  { id: 'gmail-send', app: 'gmail', action: 'Send email', icon: 'i-hugeicons-mail-send-01', kind: 'risky', level: 'ask', week: { asked: 9 }, recent: [{ what: 'Reply to Lumen Studio about the invoice', outcome: 'approved', at: '1 hour ago' }] },
  { id: 'gmail-delete', app: 'gmail', action: 'Delete email', kind: 'risky', locked: true, level: 'never', week: { blocked: 1 } },
  { id: 'slack-read', app: 'slack', action: 'Read channels', icon: 'i-hugeicons-bubble-chat', kind: 'read', level: 'allow', week: { done: 340 } },
  { id: 'slack-thread', app: 'slack', action: 'Post in threads', icon: 'i-hugeicons-bubble-chat-add', kind: 'write', level: 'allow', week: { done: 41 } },
  { id: 'slack-dm', app: 'slack', action: 'Send direct messages', icon: 'i-hugeicons-sent', kind: 'write', level: 'ask', week: { asked: 3 } },
  { id: 'slack-general', app: 'slack', action: 'Post in #general', detail: '1,284 members', kind: 'risky', locked: true, level: 'never' },
  { id: 'github-read', app: 'github', action: 'Read code', icon: 'i-hugeicons-code', kind: 'read', level: 'allow', week: { done: 128 } },
  { id: 'github-pr', app: 'github', action: 'Open pull requests', icon: 'i-hugeicons-git-pull-request', kind: 'write', level: 'allow', week: { done: 14 } },
  { id: 'github-merge', app: 'github', action: 'Merge to main', icon: 'i-hugeicons-git-merge', kind: 'risky', locked: true, level: 'ask', week: { asked: 6 } },
  { id: 'github-deploy', app: 'github', action: 'Deploy to production', icon: 'i-hugeicons-rocket-01', kind: 'risky', locked: true, level: 'never' },
  { id: 'drive-read', app: 'drive', action: 'Read files', icon: 'i-hugeicons-file-01', kind: 'read', level: 'allow', week: { done: 77 } },
  { id: 'drive-create', app: 'drive', action: 'Create docs', icon: 'i-hugeicons-file-add', kind: 'write', level: 'allow', week: { done: 12 } },
  { id: 'drive-share', app: 'drive', action: 'Share outside the company', icon: 'i-hugeicons-share-08', kind: 'risky', level: 'ask', week: { asked: 2 } },
  { id: 'drive-delete', app: 'drive', action: 'Delete files', kind: 'risky', locked: true, level: 'never' },
  { id: 'stripe-read', app: 'stripe', action: 'Read payments', icon: 'i-hugeicons-view', kind: 'read', level: 'allow', week: { done: 54 } },
  {
    id: 'stripe-refund',
    app: 'stripe',
    action: 'Issue refunds',
    icon: 'i-hugeicons-money-receive-01',
    kind: 'risky',
    level: 'allow',
    limit: { value: 50, unit: '€' },
    week: { done: 2, asked: 1 },
    recent: [
      { what: 'Refund 38 € to Hannah Kim – charged twice', outcome: 'done', at: '2 hours ago' },
      { what: 'Refund 240 € to Lumen Studio', outcome: 'approved', at: 'yesterday' },
      { what: 'Refund 12 € to Jo Park', outcome: 'done', at: '3 days ago' },
    ],
  },
  { id: 'stripe-prices', app: 'stripe', action: 'Change prices', icon: 'i-hugeicons-tag-01', kind: 'risky', locked: true, level: 'never' },
  { id: 'cal-read', app: 'calendar', action: 'Read calendar', icon: 'i-hugeicons-calendar-03', kind: 'read', level: 'allow', week: { done: 63 } },
  { id: 'cal-add', app: 'calendar', action: 'Add events', icon: 'i-hugeicons-calendar-add-01', kind: 'write', level: 'allow', week: { done: 5 } },
  { id: 'cal-invite', app: 'calendar', action: 'Invite people outside', icon: 'i-hugeicons-user-add-01', kind: 'risky', level: 'ask', week: { asked: 1 } },
  { id: 'web-browse', app: 'web', action: 'Browse pages', icon: 'i-hugeicons-globe-02', kind: 'read', level: 'allow', week: { done: 420 } },
  { id: 'web-forms', app: 'web', action: 'Fill in forms', icon: 'i-hugeicons-task-edit-01', kind: 'risky', level: 'ask', week: { asked: 4 } },
  { id: 'web-buy', app: 'web', action: 'Buy things', detail: 'With a saved card', icon: 'i-hugeicons-shopping-cart-01', kind: 'risky', locked: true, level: 'never', week: { blocked: 2 }, recent: [{ what: 'Tried to renew a domain', outcome: 'blocked', at: 'last week' }] },
]
