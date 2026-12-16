export type FieldType = 'string' | 'number' | 'date' | 'boolean' | 'enum' | (string & {})

export interface SourceLogo {
  /** Iconify name, e.g. i-logos-google-gmail */
  icon?: string
  /** Paints the icon white on a tile of this colour – for systems without a brand logo */
  tile?: string
  /** With tile: paints the icon in this colour over a white inset – for logos that are a filled badge with cut-outs */
  color?: string
  /** With tile: fills the icon's outline white and draws its inner lines in the tile colour */
  solid?: boolean
}

export interface FieldOrigin extends SourceLogo {
  /** The system the agent looked the value up in */
  source: string
  /** The call it made, e.g. accounts.search("Acme") */
  call?: string
  /** What came back */
  record?: string
}

export interface SourceField {
  id: string
  label: string
  type: FieldType
  value?: string | number | boolean
  /** The exact words in the text the value came from */
  quote?: string
  from?: FieldOrigin
  /** Marked wrong by a person – the value is struck through, `fixed` shows beside it */
  flag?: { fixed?: string | number | boolean }
}

export interface SourceDoc {
  id: string
  title: string
  text: string
  fields: SourceField[]
  source?: SourceLogo & { name: string }
  meta?: string
}

export interface SourceModel {
  id: string
  name: string
  subtitle?: string
}

export const PALETTE = ['#0190fe', '#a651f0', '#13b3a0', '#f28a2e', '#ee3e9e', '#30a46c', '#e5484d']

export function formatValue(v: SourceField['value'], type: FieldType) {
  if (v == null) return ''
  return type === 'boolean' ? String(Boolean(v)) : String(v)
}

/** Fields whose quote is in the text, each with its own colour, in field order */
export function locate(doc: SourceDoc) {
  const found = new Map<string, { start: number, end: number, color: string }>()
  let n = 0
  for (const f of doc.fields) {
    if (!f.quote) continue
    const start = doc.text.indexOf(f.quote)
    if (start < 0) continue
    found.set(f.id, { start, end: start + f.quote.length, color: PALETTE[n++ % PALETTE.length]! })
  }
  return found
}

/** The text cut into plain runs and marked quotes; overlapping quotes keep the first */
export function segments(text: string, found: ReturnType<typeof locate>) {
  const spans = [...found.entries()].map(([id, s]) => ({ id, ...s })).sort((a, b) => a.start - b.start)
  const out: { text: string, id?: string }[] = []
  let at = 0
  for (const s of spans) {
    if (s.start < at) continue
    if (s.start > at) out.push({ text: text.slice(at, s.start) })
    out.push({ text: text.slice(s.start, s.end), id: s.id })
    at = s.end
  }
  if (at < text.length) out.push({ text: text.slice(at) })
  return out
}
