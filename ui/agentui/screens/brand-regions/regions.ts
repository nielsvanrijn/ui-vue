export type BrMeasure = 'visibility' | 'sov' | 'sentiment'
export type BrTab = 'Visibility' | 'Sentiment' | 'Topics' | 'Platforms' | 'Regions' | 'Shopping' | 'Citations'
export type BrPeriod = '7d' | '15d' | '30d' | 'custom'
export type BrView = 'world' | 'americas' | 'europe' | 'asia'

export interface BrRegion {
  /** ISO 3166 numeric code, e.g. "840"; it finds the country on the map */
  id: string
  name: string
  /** ISO 3166 alpha-2 for the drawn flag, e.g. "us" */
  flag?: string
  /** In percent */
  visibility: number
  sov: number
  sentiment: number
  /** In points against the period before */
  change: Record<BrMeasure, number>
}

export const TABS: BrTab[] = ['Visibility', 'Sentiment', 'Topics', 'Platforms', 'Regions', 'Shopping', 'Citations']
export const PERIODS: { value: BrPeriod, label: string }[] = [
  { value: '7d', label: '7d' },
  { value: '15d', label: '15d' },
  { value: '30d', label: '30d' },
  { value: 'custom', label: 'Custom' },
]
export const MEASURES: { value: BrMeasure, label: string, long: string }[] = [
  { value: 'visibility', label: 'Visibility', long: 'Visibility' },
  { value: 'sov', label: 'Share of Voice', long: 'Share of voice' },
  { value: 'sentiment', label: 'Sentiment', long: 'Positive sentiment' },
]

const r = (id: string, name: string, flag: string, v: [number, number], s: [number, number], p: [number, number]): BrRegion => ({
  id, name, flag, visibility: v[0], sov: s[0], sentiment: p[0], change: { visibility: v[1], sov: s[1], sentiment: p[1] },
})

export const REGIONS: BrRegion[] = [
  r('484', 'Mexico', 'mx', [64.1, 11], [51.2, 7.9], [70.4, 2.4]),
  r('840', 'United States', 'us', [52.1, 14.5], [44.9, 6.2], [72.3, 3.1]),
  r('032', 'Argentina', 'ar', [35.5, 15.1], [28.4, 4.8], [66, -1.2]),
  r('156', 'China', 'cn', [19.5, 10], [12.3, 2.1], [58.1, -3.4]),
  r('356', 'India', 'in', [18.3, 10.1], [14.7, 3.6], [69.2, 4]),
  r('724', 'Spain', 'es', [17.2, 10.3], [15.1, -1.4], [63.8, 1.1]),
  r('276', 'Germany', 'de', [15.5, 11.4], [18.6, 2.7], [61.5, -0.6]),
  r('144', 'Sri Lanka', 'lk', [12.1, 10], [8.2, 1.9], [64.9, 2.2]),
  r('764', 'Thailand', 'th', [12.1, 12], [9.4, 2.4], [67.3, 1.8]),
  r('076', 'Brazil', 'br', [11.8, 10.2], [10.6, 3.3], [62.7, -2.1]),
  r('756', 'Switzerland', 'ch', [11.7, 11.4], [13.2, 1.2], [71.6, 0.9]),
  r('826', 'United Kingdom', 'gb', [11.5, 10.9], [16.8, -2.6], [65.4, 1.5]),
  r('250', 'France', 'fr', [9.8, 6.1], [11.4, 1.7], [59.9, -1.8]),
  r('392', 'Japan', 'jp', [8.6, 4.4], [7.9, 0.8], [68.8, 2.9]),
  r('124', 'Canada', 'ca', [8.1, 3.9], [9.7, 1.1], [73.1, 0.4]),
  r('036', 'Australia', 'au', [7.4, -1.3], [8.8, 0.6], [70.2, 1.2]),
]

export const TAGS = ['Brand', 'Competitors', 'Product', 'Pricing']
export const TOPICS = ['AI visibility', 'SEO tools', 'Analytics', 'Content']
export const PLATFORMS = ['ChatGPT', 'Perplexity', 'Gemini', 'Claude', 'Copilot']

export const pct = (n: number) => `${n.toFixed(1)}%`
export const signedPct = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n).toFixed(1)}%`
export function short(n: number) {
  if (n >= 1e6) return `${+(n / 1e6).toFixed(1)}M`
  if (n >= 1e3) return `${+(n / 1e3).toFixed(1)}k`
  return String(n)
}
