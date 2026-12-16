import type { InjectionKey, Slot } from 'vue'

/** A brand mark: an Iconify icon in the brand color, or white on a solid tile */
export interface SourceSpec {
  name: string
  icon?: string
  color?: string
  solid?: boolean
}

/** Where the agent looked a value up that isn't in the text */
export interface FieldOrigin {
  source: string
  icon?: string
  color?: string
  solid?: boolean
  /** The call it made, e.g. orders.get("48213") */
  call?: string
  /** What came back */
  record?: string
}

export interface ReviewField {
  id: string
  label: string
  type: string
  value?: string | number
  /** The exact words in the text; left out when the value isn't there */
  quote?: string
  from?: FieldOrigin
}

export interface ReviewDoc {
  id: string
  title: string
  text: string
  fields: ReviewField[]
  source?: SourceSpec
  meta?: string
  /** Names the tab */
  short?: string
}

export interface ReviewModel {
  id: string
  name: string
  subtitle?: string
}

export interface FailureCase {
  id: string
  field: string
  source: string
  wrong: string
  right?: string
  reason: string
  lesson: string
  /** The source's mark */
  logo?: Omit<SourceSpec, 'name'>
  /** How often the lesson kept the agent from the same mistake */
  avoided?: number
}

export interface FailureReason {
  label: string
  lesson: (field: string, source: string) => string
}

export const DEFAULT_REASONS: FailureReason[] = [
  { label: 'Wrong record', lesson: (field, source) => `Match the ${source} record to the input before taking ${field}` },
  { label: 'Out of date', lesson: (field, source) => `Check when ${source} last updated ${field} before trusting it` },
  { label: 'Misread', lesson: (field, source) => `Read ${field} again in ${source} instead of inferring it` },
]

/** One color per field position – words, key and line share it */
export const FIELD_COLORS = [
  { chip: 'bg-blue-500/10 text-blue-600 dark:bg-blue-400/15 dark:text-blue-300', mark: 'bg-blue-500/12 dark:bg-blue-400/20', ring: 'ring-blue-500/50', stroke: '#60a5fa' },
  { chip: 'bg-violet-500/10 text-violet-600 dark:bg-violet-400/15 dark:text-violet-300', mark: 'bg-violet-500/12 dark:bg-violet-400/20', ring: 'ring-violet-500/50', stroke: '#c084fc' },
  { chip: 'bg-teal-500/10 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300', mark: 'bg-teal-500/12 dark:bg-teal-400/20', ring: 'ring-teal-500/50', stroke: '#2dd4bf' },
  { chip: 'bg-orange-500/10 text-orange-600 dark:bg-orange-400/15 dark:text-orange-300', mark: 'bg-orange-500/12 dark:bg-orange-400/20', ring: 'ring-orange-500/50', stroke: '#fdba74' },
  { chip: 'bg-pink-500/10 text-pink-600 dark:bg-pink-400/15 dark:text-pink-300', mark: 'bg-pink-500/12 dark:bg-pink-400/20', ring: 'ring-pink-500/50', stroke: '#f472b6' },
  { chip: 'bg-green-500/10 text-green-700 dark:bg-green-400/15 dark:text-green-300', mark: 'bg-green-500/12 dark:bg-green-400/20', ring: 'ring-green-500/50', stroke: '#86efac' },
] as const

export type FieldKind = 'input' | 'lookup' | 'empty'

export function kindOf(field: ReviewField, text: string): FieldKind {
  if (field.quote && text.includes(field.quote)) return 'input'
  if (field.from) return 'lookup'
  return 'empty'
}

export interface Segment { text: string, field?: ReviewField, index?: number }

/** Splits the text around each field's quote (first match, in reading order) */
export function segments(text: string, fields: ReviewField[]): Segment[] {
  const hits = fields
    .map((field, index) => ({ field, index, at: field.quote ? text.indexOf(field.quote) : -1 }))
    .filter(h => h.at >= 0)
    .sort((a, b) => a.at - b.at)
  const out: Segment[] = []
  let pos = 0
  for (const h of hits) {
    if (h.at < pos) continue
    if (h.at > pos) out.push({ text: text.slice(pos, h.at) })
    out.push({ text: h.field.quote!, field: h.field, index: h.index })
    pos = h.at + h.field.quote!.length
  }
  if (pos < text.length) out.push({ text: text.slice(pos) })
  return out
}

export const display = (v: string | number | undefined) => (v == null ? '' : String(v))

export const LOGO_SLOT: InjectionKey<Slot | undefined> = Symbol('extraction-review-logo')
