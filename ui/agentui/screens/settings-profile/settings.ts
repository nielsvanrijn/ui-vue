import { shallowRef } from 'vue'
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

export interface SettingsToast {
  id: number
  title: string
  type: 'success' | 'default' | 'error'
}

/** How long a status pill stays, its rise and fade included */
export const TOAST_MS = 2200

/** The status pill at the bottom of the settings page; one at a time */
export const settingsToast = shallowRef<SettingsToast | null>(null)
let toastId = 0
let toastTimer: ReturnType<typeof setTimeout> | undefined

export function announce(title: string, type: SettingsToast['type'] = 'success') {
  clearTimeout(toastTimer)
  settingsToast.value = { id: ++toastId, title, type }
  toastTimer = setTimeout(() => {
    settingsToast.value = null
  }, TOAST_MS)
}

/** Writes text to the clipboard; false when the browser refuses */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  }
  catch {
    // Without clipboard permission (or on plain http) a selected textarea still copies
    const area = document.createElement('textarea')
    area.value = text
    area.style.cssText = 'position:fixed;opacity:0'
    document.body.append(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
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
