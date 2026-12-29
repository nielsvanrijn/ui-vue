export interface SupportItem {
  id: string
  label: string
  /** Iconify name, drawn in quiet gray */
  icon?: string
  /** A 20px tile: a brand logo on white, or a white icon on `color` */
  tile?: { icon: string, color?: string }
  /** A person: photo (or first letter) and presence */
  person?: { avatar?: string, presence?: 'online' | 'away' | 'offline' }
  /** The agent's pixel mark; `id` seeds its pattern, `busy` twinkles */
  agent?: { id: string, busy?: boolean } | boolean
  /** Blue round count */
  badge?: string | number
  /** Quiet number */
  meta?: string | number
  /** Unread */
  dot?: boolean
  /** Hang under the item as a tree, one level deep */
  children?: SupportItem[]
  /** Whether the children start shown; true by default */
  defaultOpen?: boolean
}

export interface SupportGroup {
  id: string
  label: string
  items: SupportItem[]
  /** Whether the group starts open; true by default */
  defaultOpen?: boolean
}

export interface SupportSla {
  label: string
  /** On the right, e.g. "4m median" */
  value?: string
  onTime: number
  atRisk?: number
  breached?: number
  onClick?: () => void
}

export interface SupportUser {
  name: string
  detail?: string
  avatar?: string
  /** Shows the settings button */
  onSettings?: () => void
}

export const SUPPORT_LABELS = {
  menu: 'menu',
  search: 'Search',
  open: 'Open sidebar',
  close: 'Close sidebar',
  settings: 'Settings',
  show: 'Show',
  hide: 'Hide',
  unread: 'unread',
  busy: 'working',
  online: 'online',
  away: 'away',
  offline: 'offline',
  onTime: 'on time',
  atRisk: 'at risk',
  breached: 'breached',
}
export type SupportLabels = typeof SUPPORT_LABELS

const PRESENCE = ['online', 'away', 'offline'] as const
export const presenceOf = (item: SupportItem) => PRESENCE.find(p => p === item.person?.presence)
export const has = (v: unknown) => v !== undefined && v !== null && v !== ''
