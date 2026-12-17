export type RelayStatus = 'working' | 'handing-off' | 'retired' | 'idle' | 'done'
export type RelayTaskStatus = 'queued' | 'working' | 'done'
export type RelayTaskKind = 'web' | 'file' | 'reviews' | 'table'

export interface RelayInstance {
  id: string
  name: string
  model?: string
  /** Iconify name for the model's logo */
  modelLogo?: string
  modelLogoClass?: string
  status?: RelayStatus
  /** One line on what it is doing */
  activity?: string
  /** Tokens in its context window */
  used: number
  /** The window's size */
  limit: number
  /** Any CSS color for its mark */
  color?: string
  /** Nine 0/1 cells for its mark while not working; seeded from its id when left out */
  pattern?: number[]
}

export interface RelayTag { label: string, color?: string }

export interface RelayTask {
  id: string
  title: string
  source?: string
  kind?: RelayTaskKind
  /** Iconify name in place of the kind's icon, e.g. a company logo */
  icon?: string
  iconClass?: string
  tokens?: number
  tags?: (string | RelayTag)[]
  /** Id of the instance whose queue it sits in */
  owner: string
  status: RelayTaskStatus
}

export interface RelayHandoff {
  from: string
  to: string
  summary: string
  tokens?: number
}

export const KIND_ICON: Record<RelayTaskKind, string> = {
  web: 'i-lucide-globe',
  file: 'i-lucide-file-text',
  reviews: 'i-hugeicons-star',
  table: 'i-lucide-table',
}

export function formatK(n: number) {
  if (n < 1000) return String(Math.round(n))
  const k = n / 1000
  return `${k >= 10 ? Math.round(k) : +k.toFixed(1)}k`
}
