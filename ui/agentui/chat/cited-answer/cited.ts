export interface CitedSource {
  id: string
  title: string
  site: string
  url?: string
  date?: string
  /** The passage your retrieval step actually used */
  quote?: string
  /** Exact phrases of the quote to mark; left out, shared long words are marked */
  highlight?: string[]
  /** Iconify name for the source's tile; the `source-icon` slot overrides it */
  icon?: string
}

export interface CitedSegment {
  text: string
  /** Source ids – one marker each; unknown ids are skipped */
  cite?: string[]
  /** Starts a new paragraph */
  paragraph?: boolean
}

export interface QuotePart { text: string, mark: boolean }

export interface SegmentPart {
  lead: string
  body: string
  /** The last word, kept on one line with the markers */
  tail: string
  trail: string
  cite: string[]
}

export function splitSegment(text: string, cite: string[]): SegmentPart {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!
  const core = m[2] ?? ''
  if (!cite.length) return { lead: m[1] ?? '', body: core, tail: '', trail: m[3] ?? '', cite }
  const w = /(\S+)$/.exec(core)
  const tail = w ? w[1]! : ''
  return { lead: m[1] ?? '', body: core.slice(0, core.length - tail.length), tail, trail: m[3] ?? '', cite }
}

const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu

function isKeyWord(w: string) {
  return /\d/.test(w) || [...w].length >= 5
}

/** Splits a quote into marked and plain runs – exact phrases, or long words shared with the citing text */
export function markQuote(quote: string, highlight: string[] | undefined, citing: string): QuotePart[] {
  const ranges: [number, number][] = []
  const lower = quote.toLowerCase()
  if (highlight?.length) {
    for (const h of highlight) {
      const needle = h.trim().toLowerCase()
      if (!needle) continue
      let i = lower.indexOf(needle)
      while (i !== -1) {
        ranges.push([i, i + needle.length])
        i = lower.indexOf(needle, i + needle.length)
      }
    }
  }
  else {
    const shared = new Set((citing.toLowerCase().match(WORD) ?? []).filter(isKeyWord))
    for (const m of quote.matchAll(WORD)) {
      if (isKeyWord(m[0]) && shared.has(m[0].toLowerCase())) ranges.push([m.index!, m.index! + m[0].length])
    }
  }
  ranges.sort((a, b) => a[0] - b[0])
  const merged: [number, number][] = []
  for (const r of ranges) {
    const last = merged.at(-1)
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1])
    else merged.push([...r])
  }
  const parts: QuotePart[] = []
  let at = 0
  for (const [a, b] of merged) {
    if (a > at) parts.push({ text: quote.slice(at, a), mark: false })
    parts.push({ text: quote.slice(a, b), mark: true })
    at = b
  }
  if (at < quote.length) parts.push({ text: quote.slice(at), mark: false })
  return parts
}
