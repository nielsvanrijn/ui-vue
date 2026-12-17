export interface PexKeyword {
  id: string
  text: string
  /** How many times a month people ask it */
  volume: number
  /** Against last month, as a count */
  change: number
  /** Twelve months for the sparkline, oldest first */
  trend?: number[]
}

export interface PexResult {
  text: string
  volume: number
  change: number
  trend: number[]
  /** How often answers mention you, 0–1 */
  share: number
}

export type PexMode = 'keyword' | 'url'

/** A steady number from a string, 0–1 */
export function seeded(text: string, salt = 0) {
  let h = 2166136261 ^ salt
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return ((h >>> 0) % 10000) / 10000
}

/** Twelve months that end in `rising` or falling, with some wobble */
export function trendOf(text: string, dir: 1 | -1 = 1) {
  return Array.from({ length: 12 }, (_, i) => 40 + dir * i * 2.6 + (seeded(text, i) - 0.5) * 26)
}

const kw = (text: string, volume: number, change: number, dir?: 1 | -1): PexKeyword => ({
  id: text.replace(/\W+/g, '-'),
  text,
  volume,
  change,
  trend: dir ? trendOf(text, dir) : undefined,
})

export const POPULAR: PexKeyword[] = [
  kw('acme components', 205e3, 2.1e3),
  kw('northwind vs semrush', 195e3, 2.1e3),
  kw('northwind ai visibility', 147e3, 2.1e3),
  kw('geo', 133e3, -2.1e3),
  kw('aeo', 131e3, 2.1e3),
  kw('seo vs aeo', 108e3, -2.1e3),
  kw('boost ai visibility', 114e3, 2.1e3),
]

export const RISING: PexKeyword[] = [
  kw('generative ai tools', 135e3, 2.1e3, 1),
  kw('aeo', 120e3, 1.4e3, 1),
  kw('generative ai', 97e3, 1.8e3, 1),
  kw('boost ai visibility', 72e3, 3.4e3, 1),
  kw('google ai overviews', 70e3, 2.9e3, 1),
  kw('ai content optimization', 64e3, 6.4e3, 1),
  kw('seo', 42e3, 7.1e3, 1),
]

export const FALLING: PexKeyword[] = [
  kw('best seo tools 2026', 88.1e3, -5.6e3, -1),
  kw('geo', 133e3, -2.1e3, -1),
  kw('seo vs aeo', 108e3, -2.1e3, -1),
  kw('northwind ai', 35e3, -2.7e3, -1),
  kw('keyword research tool', 51.2e3, -1.9e3, -1),
  kw('backlink checker', 33.8e3, -1.4e3, -1),
  kw('rank tracker', 27.5e3, -1.1e3, -1),
]

export const PROMPTS: PexKeyword[] = [
  kw('northwind ai visibility', 549e3, 76.2e3, 1),
  kw('boost ai visibility', 72e3, 3.4e3, 1),
  kw('how to rank in chatgpt answers', 412e3, 38.5e3, 1),
  kw('best ai search tools', 318e3, 21.4e3, 1),
  kw('what is answer engine optimization', 204e3, 15.2e3, 1),
  kw('ai visibility tracker', 96.4e3, 8.1e3, 1),
  kw('generative engine optimization', 88e3, 9.7e3, 1),
  kw('chatgpt brand mentions', 61.3e3, 4.2e3, 1),
  kw('google ai overviews ranking', 70e3, 2.9e3, 1),
  kw('perplexity seo', 44.8e3, -1.2e3, -1),
  kw('ai content optimization', 64e3, 6.4e3, 1),
  kw('seo vs aeo', 108e3, -2.1e3, -1),
  kw('llm seo checklist', 23.6e3, 3.1e3, 1),
]

/** Made-up but steady numbers for a prompt; mentions are higher when the prompt names the brand */
export function guess(text: string, brand: string): PexResult {
  const known = [...PROMPTS, ...POPULAR, ...RISING, ...FALLING].find(k => k.text.toLowerCase() === text.toLowerCase())
  const r = seeded(text)
  const volume = known?.volume ?? Math.round(2e3 + r * 120e3)
  const change = known?.change ?? Math.round((seeded(text, 7) - 0.55) * volume * 0.08)
  const named = text.toLowerCase().includes(brand.toLowerCase())
  return {
    text,
    volume,
    change,
    trend: known?.trend ?? trendOf(text, change < 0 ? -1 : 1),
    share: named ? 0.6 + r * 0.3 : seeded(text, 3) < 0.5 ? 0 : seeded(text, 5) * 0.5,
  }
}

/** The prompts a page answers, made up from its address */
export function guessForPage(url: string, brand: string): PexResult[] {
  const picks = [...PROMPTS].sort((a, b) => seeded(url + a.text) - seeded(url + b.text)).slice(0, 4)
  return picks.map(p => guess(p.text, brand))
}

/** 549.4k, 1.2M, 1.2B */
export function short(n: number) {
  const a = Math.abs(n)
  const f = (v: number) => String(+v.toFixed(1))
  if (a >= 1e9) return `${f(n / 1e9)}B`
  if (a >= 1e6) return `${f(n / 1e6)}M`
  if (a >= 1e3) return `${f(n / 1e3)}k`
  return String(Math.round(n))
}

/** Points of a 48 × 16 sparkline */
export function sparkPath(values: number[]) {
  const min = Math.min(...values)
  const span = Math.max(...values) - min || 1
  return values.map((v, i) => `${i ? 'L' : 'M'}${(1 + (i / Math.max(1, values.length - 1)) * 46).toFixed(1)} ${(15 - ((v - min) / span) * 14).toFixed(1)}`).join('')
}
