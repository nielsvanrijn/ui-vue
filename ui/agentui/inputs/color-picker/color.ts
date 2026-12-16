/** A preset: a color, or a color with a name ("Blue") that is read out and shown as its tooltip */
export type ColorPreset = string | { value: string, label: string }

export interface Rgba { r: number, g: number, b: number, a: number }
export interface Hsva { h: number, s: number, v: number, a: number }

export const FALLBACK = '#0190fe'

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const hex2 = (n: number) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0')
export const COMPLETE = /^(#?([0-9a-f]{6}|[0-9a-f]{8})|rgba?\(.*\))$/i
const NUM = /^-?(\d+\.?\d*|\.\d+)%?$/

/** "#0190fe", "0190FE", "#09f", "#0190fecc", "rgb(1, 144, 254)", "rgb(1 144 254 / 80%)", "rgba(1,144,254,.8)" – or null */
export function parse(input: string): Rgba | null {
  const s = String(input ?? '').trim().toLowerCase()
  const h = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s)?.[1]
  if (h) {
    const full = h.length <= 4 ? [...h].map(ch => ch + ch).join('') : h
    const n = (i: number) => Number.parseInt(full.slice(i, i + 2), 16)
    return { r: n(0), g: n(2), b: n(4), a: full.length === 8 ? n(6) / 255 : 1 }
  }
  const body = /^rgba?\(([^)]*)\)$/.exec(s)?.[1]
  if (body == null) return null
  const parts = body.trim().split(/\s*[,/]\s*|\s+/).filter(Boolean)
  if ((parts.length !== 3 && parts.length !== 4) || !parts.every(p => NUM.test(p))) return null
  const ch = (p: string) => clamp(Math.round(p.endsWith('%') ? Number.parseFloat(p) * 2.55 : Number.parseFloat(p)), 0, 255)
  const a = parts[3] == null ? 1 : clamp(parts[3].endsWith('%') ? Number.parseFloat(parts[3]) / 100 : Number.parseFloat(parts[3]), 0, 1)
  return { r: ch(parts[0]!), g: ch(parts[1]!), b: ch(parts[2]!), a }
}

/** Lowercase #rrggbb – with alpha on and below 100%, #rrggbbaa */
export const format = (c: Rgba, withAlpha: boolean) => `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}${withAlpha && c.a < 1 ? hex2(c.a * 255) : ''}`
export const paint = (c: Rgba) => `rgb(${Math.round(c.r)} ${Math.round(c.g)} ${Math.round(c.b)} / ${c.a})`

export function toRgba({ h, s, v, a }: Hsva): Rgba {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255)
  }
  return { r: f(5), g: f(3), b: f(1), a }
}

/** Grays have no hue (and black no saturation) – those keep what the picker had, so the thumbs don't jump */
export function toHsva({ r, g, b, a }: Rgba, keepH: number, alpha?: boolean, keepS = 0): Hsva {
  const R = r / 255
  const G = g / 255
  const B = b / 255
  const max = Math.max(R, G, B)
  const d = max - Math.min(R, G, B)
  let h = keepH
  if (d > 0) {
    h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4
    h = (h * 60 + 360) % 360
  }
  return { h, s: max === 0 ? keepS : d / max, v: max, a: alpha ? a : 1 }
}

export const hueName = (h: number) =>
  h < 15 ? 'red' : h < 45 ? 'orange' : h < 70 ? 'yellow' : h < 165 ? 'green' : h < 195 ? 'cyan' : h < 255 ? 'blue' : h < 290 ? 'purple' : h < 335 ? 'pink' : 'red'

/** Under the button, or over it when there is more room there; the edge it lines up with switches when it would stick out */
export function place(el: HTMLElement, r: DOMRect, side: 'top' | 'bottom', align: 'start' | 'end') {
  const pad = 8
  const gap = 6
  const vw = document.documentElement.clientWidth || window.innerWidth
  const vh = window.innerHeight
  el.style.maxHeight = ''
  const w = el.offsetWidth
  const h = el.offsetHeight
  const room = { bottom: vh - r.bottom - gap - pad, top: r.top - gap - pad }
  let s = side
  if (room[s] < h && room[s === 'top' ? 'bottom' : 'top'] > room[s]) s = s === 'top' ? 'bottom' : 'top'
  const fit = Math.min(h, Math.max(160, room[s]))
  const top = s === 'bottom' ? r.bottom + gap : r.top - gap - fit
  let a = align
  let left = a === 'start' ? r.left : r.right - w
  if (a === 'start' && left + w > vw - pad && r.right - w >= pad) {
    a = 'end'
    left = r.right - w
  }
  else if (a === 'end' && left < pad && r.left + w <= vw - pad) {
    a = 'start'
    left = r.left
  }
  left = Math.min(Math.max(pad, left), vw - pad - w)
  if (h > fit) el.style.maxHeight = `${fit}px`
  el.style.top = `${Math.round(top)}px`
  el.style.left = `${Math.round(left)}px`
  el.dataset.side = s
  el.dataset.align = a
}
