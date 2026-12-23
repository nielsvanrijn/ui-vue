export type OnboardingStep = 1 | 2 | 3 | 4

export interface OnboardingValues {
  workspace: string
  slug: string
  teamSize: string
  /** Ids of the connected tools */
  tools: string[]
  invites: string[]
  role: 'Member' | 'Admin' | 'Guest'
  /** Id of the chosen agent template, or undefined when the last step was skipped */
  template?: string
}

export const TEAM_SIZES = ['Just me', '2–10', '11–50', '51–200', '200+']

export const TOOLS: { id: string, name: string, logo: string, tint?: string, text: string }[] = [
  { id: 'slack', name: 'Slack', logo: 'i-logos-slack-icon', text: 'Ask your agents from any channel and get their reports there.' },
  { id: 'notion', name: 'Notion', logo: 'i-logos-notion-icon', text: 'Search pages while you chat and save answers as docs.' },
  { id: 'drive', name: 'Google Drive', logo: 'i-logos-google-drive', text: 'Pick files from Drive and let agents read them for context.' },
  { id: 'hubspot', name: 'HubSpot', logo: 'i-simple-icons-hubspot', tint: 'text-[#ff7a59]', text: 'Look up contacts and deals, and log what agents find.' },
  { id: 'linear', name: 'Linear', logo: 'i-simple-icons-linear', tint: 'text-[#5e6ad2]', text: 'Turn requests from chat into issues and follow them to release.' },
  { id: 'calendar', name: 'Google Calendar', logo: 'i-logos-google-calendar', text: 'Schedule agent runs and prepare briefs before meetings.' },
]

export const TEMPLATES = [
  { id: 'weekly-report', name: 'Weekly report', icon: 'i-hugeicons-analytics-01', text: 'Pulls numbers and updates from your tools into a short Monday summary.', when: 'Every Monday' },
  { id: 'lead-research', name: 'Lead research', icon: 'i-hugeicons-user-search-01', text: 'Researches new sign-ups and adds company notes to your CRM.', when: 'On new leads' },
  { id: 'support-triage', name: 'Support triage', icon: 'i-hugeicons-customer-support', text: 'Sorts incoming requests, drafts replies and flags anything urgent.', when: 'On new tickets' },
]

export const STEPS = [
  { title: 'Workspace', time: 'About 1 min' },
  { title: 'Connect your tools', time: 'About 1 min' },
  { title: 'Invite your team', time: 'Under a minute' },
  { title: 'Your first agent', time: 'About 1 min' },
]

/** "Acme Inc." → "acme-inc" */
export function slugify(name: string) {
  return name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32)
}

export function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim())
}
