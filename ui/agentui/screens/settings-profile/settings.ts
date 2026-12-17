import { toast } from '../../feedback/toaster/toast'
import type { ShellGroup, ShellUser } from '../app-shell/shell'

export type { ShellUser as SettingsUser }

/** The settings sidebar: a person's own pages, then the workspace's */
export const SETTINGS_GROUPS: ShellGroup[] = [
  {
    label: 'Personal',
    items: [
      { label: 'Profile', icon: 'i-hugeicons-user' },
      { label: 'Preferences', icon: 'i-hugeicons-sliders-horizontal' },
      { label: 'Notifications', icon: 'i-hugeicons-notification-02' },
      { label: 'Privacy', icon: 'i-hugeicons-shield-01' },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { label: 'General', icon: 'i-hugeicons-settings-01' },
      { label: 'Members', icon: 'i-hugeicons-user-multiple-02' },
      { label: 'Models', icon: 'i-hugeicons-cpu' },
      { label: 'Security', icon: 'i-hugeicons-square-lock-02' },
      { label: 'Billing', icon: 'i-hugeicons-credit-card' },
    ],
  },
]

/** The toaster every settings screen announces its saves in */
export const SETTINGS_TOASTER = 'settings'

export function announce(title: string, type: 'success' | 'default' | 'error' = 'success') {
  const options = { toaster: SETTINGS_TOASTER, duration: 2400 }
  if (type === 'success') toast.success(title, options)
  else if (type === 'error') toast.error(title, options)
  else toast(title, options)
}

/** Writes text to the clipboard; false when the browser refuses */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  }
  catch {
    return false
  }
}

export interface ProfileValues {
  firstName: string
  lastName: string
  email: string
  role?: string
  timezone: string
  weekStart: string
  context: string
  avatar?: string
  hasPassword?: boolean
}

export const SAMPLE_PROFILE: ProfileValues = {
  firstName: 'Alex',
  lastName: 'Morgan',
  email: 'alex@acme.com',
  timezone: 'Europe/Vienna',
  weekStart: 'Monday',
  context: '',
  hasPassword: false,
}
