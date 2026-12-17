export type AccountSignal = 'hiring' | 'funding' | 'launch' | 'market' | 'growth' | 'leadership'

export interface Account {
  id: string
  name: string
  country: string
  /** Glyph and colour of the company's mark; its first letter without it */
  logo?: { icon: string, color: string }
  signal?: AccountSignal | string
  people?: number
  /** Team growth over 90 days, in percent */
  growth?: number
  /** Hours since the agent found it */
  found?: number
  /** Hours since it was added to the database; found + 24 without it */
  added?: number
  /** 0–100 */
  fit?: number
  domain?: string
  industry?: string
  founded?: number
  /** Funding stage, e.g. "Series A" */
  stage?: string
  /** Open roles behind a hiring signal */
  roles?: number
}

export const SIGNALS: Record<AccountSignal, { label: string, tone: string }> = {
  hiring: { label: 'Hiring surge', tone: 'pink' },
  funding: { label: 'New funding', tone: 'blue' },
  launch: { label: 'Product launch', tone: 'purple' },
  market: { label: 'New market', tone: 'green' },
  growth: { label: 'Team growth', tone: 'orange' },
  leadership: { label: 'New leadership', tone: 'cyan' },
}

export function signalOf(s?: string) {
  if (!s) return undefined
  return SIGNALS[s as AccountSignal] ?? { label: s, tone: 'gray' }
}

/** What the agent saw, as one line */
export function signalLine(a: Account) {
  switch (a.signal) {
    case 'funding': return `Raised a ${a.stage ?? 'new'} round`
    case 'hiring': return `Opened ${a.roles ?? 'several'} new roles in the last 30 days`
    case 'market': return `Started selling outside ${a.country}`
    case 'launch': return 'Launched a new product line'
    case 'growth': return `Team grew ${Math.abs(a.growth ?? 0)}% in 90 days`
    case 'leadership': return 'Hired a new VP of Sales'
    default: return signalOf(a.signal)?.label ?? 'Found by the agent'
  }
}

export function fitWord(fit?: number) {
  if (fit == null || Number.isNaN(fit)) return undefined
  return fit >= 80 ? 'Strong fit' : fit >= 60 ? 'Good fit' : 'Loose fit'
}

export function clampFit(fit?: number) {
  return fit == null || Number.isNaN(fit) ? undefined : Math.max(0, Math.min(100, Math.round(fit)))
}

export function hoursAgo(h?: number) {
  if (h == null || Number.isNaN(h)) return '–'
  if (h < 1) return 'Just now'
  if (h < 24) return `${Math.round(h)}h ago`
  return `${Math.floor(h / 24)}d ago`
}

export function growthText(g?: number) {
  if (g == null || Number.isNaN(g)) return '–'
  return `${g > 0 ? '+' : ''}${g}% in 90 days`
}

export const COMPANIES = [
  { name: 'Acme', icon: 'i-hugeicons-hexagon-01' },
  { name: 'Northwind', icon: 'i-hugeicons-wind-power' },
  { name: 'Northwind Labs', icon: 'i-hugeicons-test-tube' },
]

export const DEFAULT_ACCOUNTS: Account[] = [
  { id: 'a1', name: 'Bluepeak', country: 'Canada', logo: { icon: 'i-hugeicons-mountain', color: '#3b6cf6' }, signal: 'funding', people: 214, growth: 18, found: 2, added: 26, fit: 92, domain: 'bluepeak.io', industry: 'Climate software', founded: 2019, stage: 'Series A' },
  { id: 'a2', name: 'Lumen Health', country: 'United Kingdom', logo: { icon: 'i-hugeicons-sun-03', color: '#f5a524' }, signal: 'hiring', people: 486, growth: 31, found: 5, added: 29, fit: 86, domain: 'lumenhealth.co.uk', industry: 'Digital health', founded: 2017, stage: 'Series B', roles: 19 },
  { id: 'a3', name: 'Orbit Freight', country: 'Netherlands', logo: { icon: 'i-hugeicons-orbit-01', color: '#1a9bf0' }, signal: 'market', people: 1240, growth: 7, found: 9, added: 33, fit: 71, domain: 'orbitfreight.nl', industry: 'Logistics', founded: 2014, stage: 'Series C' },
  { id: 'a4', name: 'Fernway', country: 'Germany', logo: { icon: 'i-hugeicons-leaf-01', color: '#22a447' }, signal: 'launch', people: 96, growth: 22, found: 14, added: 38, fit: 88, domain: 'fernway.de', industry: 'Outdoor retail', founded: 2020, stage: 'Seed' },
  { id: 'a5', name: 'Quanta Retail', country: 'United States', logo: { icon: 'i-hugeicons-dashboard-circle', color: '#8b5cf6' }, signal: 'growth', people: 3120, growth: 12, found: 20, added: 48, fit: 64, domain: 'quantaretail.com', industry: 'Retail analytics', founded: 2011, stage: 'Series D' },
  { id: 'a6', name: 'Halcyon AI', country: 'France', logo: { icon: 'i-hugeicons-sun-01', color: '#ec4899' }, signal: 'funding', people: 58, growth: 64, found: 26, added: 50, fit: 95, domain: 'halcyon.ai', industry: 'AI infrastructure', founded: 2022, stage: 'Seed' },
  { id: 'a7', name: 'Kestrel Pay', country: 'Singapore', logo: { icon: 'i-hugeicons-arrow-up-01', color: 'currentColor' }, signal: 'leadership', people: 730, growth: 4, found: 30, added: 52, fit: 58, domain: 'kestrelpay.sg', industry: 'Payments', founded: 2016, stage: 'Series B' },
  { id: 'a8', name: 'Mosaic Learning', country: 'Australia', logo: { icon: 'i-hugeicons-grid-view', color: '#f97316' }, signal: 'hiring', people: 342, growth: 27, found: 40, added: 54, fit: 77, domain: 'mosaiclearning.com.au', industry: 'Education', founded: 2018, stage: 'Series A', roles: 14 },
  { id: 'a9', name: 'Tidepool', country: 'Portugal', logo: { icon: 'i-hugeicons-wave', color: '#06b6d4' }, signal: 'launch', people: 41, growth: 15, found: 50, added: 72, fit: 81, domain: 'tidepool.pt', industry: 'Marine tech', founded: 2021, stage: 'Pre-seed' },
  { id: 'a10', name: 'Ardent Robotics', country: 'Japan', logo: { icon: 'i-hugeicons-robot-01', color: '#ef4444' }, signal: 'market', people: 1890, growth: 9, found: 60, added: 96, fit: 69, domain: 'ardentrobotics.jp', industry: 'Robotics', founded: 2013, stage: 'Series C' },
  { id: 'a11', name: 'Corvid Security', country: 'Israel', logo: { icon: 'i-hugeicons-shield-01', color: '#8e8e93' }, signal: 'growth', people: 412, growth: 19, found: 80, added: 100, fit: 74, domain: 'corvidsec.io', industry: 'Cybersecurity', founded: 2015, stage: 'Series B' },
  { id: 'a12', name: 'Sundial Energy', country: 'Spain', logo: { icon: 'i-hugeicons-pie-chart', color: '#eab308' }, signal: 'leadership', people: 1105, growth: -3, found: 100, added: 120, fit: 42, domain: 'sundial.energy', industry: 'Solar energy', founded: 2010, stage: 'Series D' },
]
