export type RouterStatus = 'active' | 'idle'
export type RequestStatus = 'new' | 'routing' | 'routed' | 'escalated' | 'done'
export type RequestChannel = 'email' | 'chat' | 'ticket' | 'call' | 'slack'

export interface RouterAgent {
  id: string
  name: string
  model?: string
  /** Iconify name of the model maker's logo, before the model's name */
  modelIcon?: string
  /** Extra class on that logo, e.g. a brand color */
  modelIconClass?: string
  status?: RouterStatus
  activity?: string
  /** 0–1 */
  load?: number
  /** Shown as "n in queue"; defaults to the tasks that reached its queue */
  queue?: number
  /** A person: no card in lanes – requests to them go along the Human line */
  human?: boolean
  color?: string
  /** The pixel mark as nine 0/1 characters, row by row */
  mark?: string
  /** Iconify name instead of the pixel mark */
  logo?: string
}

/** color: any CSS color; var(--rtr-red) and var(--rtr-violet) follow light and dark */
export type RequestTag = string | { label: string, color?: string }

export interface RouterRequest {
  id: string
  title: string
  from?: string
  channel?: RequestChannel
  /** Iconify name instead of the channel's icon */
  icon?: string
  preview?: string
  status: RequestStatus
  /** Agent id it went to */
  to?: string
  /** 0–1 */
  confidence?: number
  scores?: Record<string, number>
  reason?: string
  tags?: RequestTag[]
}

export const CHANNEL: Record<RequestChannel, { icon: string, label: string }> = {
  email: { icon: 'i-hugeicons-mail-01', label: 'Email' },
  chat: { icon: 'i-hugeicons-message-01', label: 'Chat' },
  ticket: { icon: 'i-hugeicons-ticket-01', label: 'Ticket' },
  call: { icon: 'i-lucide-phone', label: 'Call' },
  slack: { icon: 'i-logos-slack-icon', label: 'Slack' },
}

export const AGENT_PALETTE = ['#a651f0', '#14b3f0', '#5fc88a', '#f472b6', '#fb923c', '#facc15']

export const pct = (v: number | undefined) => `${Math.round((v ?? 0) * 100)}%`
