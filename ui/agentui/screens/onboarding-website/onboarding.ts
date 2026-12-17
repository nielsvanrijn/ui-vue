export type OnboardingTone = 'friendly' | 'neutral' | 'formal'
export type OnboardingLength = 'short' | 'balanced' | 'detailed'
export type OnboardingLayout = 'inset' | 'flat'

/** Which part of the dashboard the window glides to */
export type DashboardFocus = 'top' | 'agent' | 'table' | 'chat'

export interface DashboardSource {
  domain: string
  /** queued: still being typed · learning: added */
  state?: 'queued' | 'learning'
}

/** What the decorative dashboard shows; everything left out stays a skeleton */
export interface DashboardState {
  focus?: DashboardFocus
  /** Workspace name, the first letter becomes its mark */
  brand?: string
  /** The assistant's name on its card and over its replies */
  name?: string
  /** Greeting in the assistant's card */
  greeting?: string
  aliases?: string[]
  sources?: DashboardSource[]
  /** Reply in the test chat */
  reply?: string
  /** undefined: skeleton · '': it answers everything itself · an address: it hands over to it */
  handoverTo?: string
  /** The dashboard comes alive: tabs, numbers and a Live tag */
  live?: boolean
}

/** "https://www.Docs.Northwind.com/start?x" → "docs.northwind.com" */
export function cleanDomain(raw: string): string {
  return raw.trim().toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.$/, '')
}

export function isDomain(domain: string): boolean {
  return /^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(domain)
}

/** "help.northwind.co.uk" → "Northwind" */
export function brandFromDomain(domain?: string): string | undefined {
  if (!domain) return undefined
  const parts = cleanDomain(domain).split('.').filter(Boolean)
  if (parts.length < 2) return undefined
  const sld = ['co', 'com', 'org', 'net', 'ac', 'gov'].includes(parts[parts.length - 2]!) && parts.length > 2
    ? parts[parts.length - 3]!
    : parts[parts.length - 2]!
  return sld.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

export function assistantName(brand?: string, name?: string) {
  return name?.trim() || (brand ? `${brand} Assistant` : 'Your assistant')
}

/** The card's greeting; without a chosen name it introduces itself as "the <brand> assistant" */
export function greetingFor(tone: OnboardingTone, name: string | undefined, brand?: string) {
  const who = name?.trim() || (brand ? `the ${brand} assistant` : 'your assistant')
  if (tone === 'friendly') return `Hey! I'm ${who} – what can I help you with today?`
  if (tone === 'formal') return `Good day. I am ${who}. How may I assist you?`
  return `Hi, I'm ${who} – ask me anything about our products, plans or your account.`
}

export const TEST_QUESTION = 'Can I change my plan mid-month?'

const REPLIES: Record<OnboardingTone, Record<OnboardingLength, string>> = {
  friendly: {
    short: 'Sure thing – any time!',
    balanced: 'Sure thing! You can switch any time – we\'ll prorate the difference for you.',
    detailed: 'Sure thing! You can switch any time under Settings → Plan. We\'ll prorate the difference, so you only pay for the days you spent on each plan.',
  },
  neutral: {
    short: 'Yes, at any time.',
    balanced: 'Yes. You can change your plan at any time; the difference is prorated.',
    detailed: 'Yes. You can change your plan at any time under Settings → Plan. The difference is prorated, so you pay only for the days on each plan.',
  },
  formal: {
    short: 'Certainly, at any time.',
    balanced: 'Certainly. Your plan may be changed at any time, and the difference will be prorated accordingly.',
    detailed: 'Certainly. Your plan may be changed at any time under Settings → Plan. The difference will be prorated, so that you are charged only for the days on each plan.',
  },
}

export function replyFor(tone: OnboardingTone = 'neutral', length: OnboardingLength = 'balanced') {
  return REPLIES[tone][length]
}

export const TONES: { value: OnboardingTone, label: string }[] = [
  { value: 'friendly', label: 'Friendly' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'formal', label: 'Formal' },
]
export const LENGTHS: { value: OnboardingLength, label: string }[] = [
  { value: 'short', label: 'Short' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'detailed', label: 'Detailed' },
]

export function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim())
}

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}
