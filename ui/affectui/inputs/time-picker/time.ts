/** Times as minutes after midnight; values as "HH:mm" (24 h), like a native time input */
export const DAY = 24 * 60
const pad = (n: number) => String(n).padStart(2, '0')

/** "HH:mm" (seconds allowed) → minutes, or null */
export function fromValue(v?: string | null) {
  const m = typeof v === 'string' ? v.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/) : null
  if (!m) return null
  const h = Number(m[1])
  const mi = Number(m[2])
  return h < 24 && mi < 60 ? h * 60 + mi : null
}
export const toValue = (t: number) => `${pad(Math.floor(t / 60))}:${pad(t % 60)}`
export const norm = (s: string) => s.toLowerCase().replace(/[.\s  ]/g, '')

/** The zeros of the digit sets people type times in (Arabic-Indic, Persian, Devanagari, Thai, full-width …) */
const ZEROS = [0x660, 0x6F0, 0x966, 0x9E6, 0xA66, 0xAE6, 0xB66, 0xBE6, 0xC66, 0xCE6, 0xD66, 0xE50, 0xED0, 0xF20, 0x1040, 0x17E0, 0x1810, 0xFF10]
/** "٩:٣٠" → "9:30" */
export function latinDigits(s: string) {
  return s.replace(/\p{Nd}/gu, (c) => {
    const cp = c.codePointAt(0)!
    const zero = ZEROS.find(z => cp >= z && cp <= z + 9)
    return zero == null ? c : String(cp - zero)
  })
}

/** A locale the browser knows, or undefined (the browser's own) */
export function safeLocale(locale?: string) {
  if (!locale) return undefined
  try {
    return Intl.getCanonicalLocales(locale)[0]
  }
  catch {
    return undefined
  }
}

/**
 * What people type: "9", "930", "9:30", "09.30", "9h30", "9:30 pm", "9p", "21:30", "2130" – and the locale's own
 * day periods, before or after ("下午3:30", "오후 3:30"). Without a period the hour is read as 24 h.
 */
export function parseTime(text: string, am: Set<string>, pm: Set<string>): number | null {
  const t = latinDigits(text).trim().toLowerCase()
  if (!t) return null
  let pre = ''
  let post = ''
  let h: number
  let mi = 0
  const a = t.match(/^(\D*?)\s*(\d{1,2})(?:\s*[:.h]\s*(\d{2}))?\s*(\D*)$/)
  const b = a ? null : t.match(/^(\D*?)\s*(\d{3,4})\s*(\D*)$/)
  if (a) {
    pre = a[1] ?? ''
    post = a[4] ?? ''
    h = Number(a[2])
    mi = a[3] ? Number(a[3]) : 0
  }
  else if (b) {
    pre = b[1] ?? ''
    post = b[3] ?? ''
    h = Number(b[2]!.slice(0, -2))
    mi = Number(b[2]!.slice(-2))
  }
  else return null
  const before = norm(pre)
  const after = norm(post)
  if (before && after) return null
  const word = before || after
  const period = !word ? null : am.has(word) ? 'am' : pm.has(word) ? 'pm' : undefined
  if (period === undefined || mi > 59) return null
  if (period) {
    if (h < 1 || h > 12) return null
    h = (h % 12) + (period === 'pm' ? 12 : 0)
  }
  else if (h === 24 && mi === 0) h = 0
  else if (h > 23) return null
  return h * 60 + mi
}

/** The locale's time format and its words for before and after noon */
export function timeFormat(locale: string | undefined, hourCycle?: 12 | 24) {
  const twelve = hourCycle === 12 || hourCycle === 24
    ? hourCycle === 12
    : /h1[12]/.test(new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hourCycle ?? '')
  const f = new Intl.DateTimeFormat(locale, { hour: twelve ? 'numeric' : '2-digit', minute: '2-digit', hourCycle: twelve ? 'h12' : 'h23' })
  const period = (h: number) => {
    const part = new Intl.DateTimeFormat(locale, { hour: 'numeric', hourCycle: 'h12' }).formatToParts(new Date(2000, 0, 1, h)).find(p => p.type === 'dayPeriod')
    return part ? norm(part.value) : ''
  }
  return {
    format: (t: number) => f.format(new Date(2000, 0, 1, Math.floor(t / 60), t % 60)),
    am: new Set(['a', 'am', period(1)].filter(Boolean)),
    pm: new Set(['p', 'pm', period(13)].filter(Boolean)),
  }
}

/** Under the field (or above it when there is more room there), as wide as the field, always inside the window */
export function place(el: HTMLElement, field: HTMLElement) {
  const r = field.getBoundingClientRect()
  const gap = 4
  const edge = 8
  const vw = document.documentElement.clientWidth || window.innerWidth
  const vh = window.innerHeight
  const width = Math.min(Math.max(r.width, 120), vw - 2 * edge)
  el.style.width = `${width}px`
  const want = Math.min(el.scrollHeight, 264)
  const below = vh - r.bottom - gap - edge
  const above = r.top - gap - edge
  const up = below < Math.min(want, 160) && above > below
  const room = Math.max(120, Math.min(264, up ? above : below))
  el.style.maxHeight = `${room}px`
  const h = Math.min(want, room)
  el.style.left = `${Math.round(Math.min(Math.max(edge, r.left), vw - edge - width))}px`
  el.style.top = `${Math.round(up ? r.top - gap - h : r.bottom + gap)}px`
  el.toggleAttribute('data-up', up)
}
