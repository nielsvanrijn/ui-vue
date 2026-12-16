export interface MemoryArtifact {
  name: string
  /** "chat", "email", "link" – otherwise the file extension picks the logo */
  kind?: string
  /** Iconify name, overrides the logo picked from the name */
  logo?: string
  href?: string
}

export interface Memory {
  id: string
  text: string
  source?: string
  tag?: string
  artifact?: MemoryArtifact
  /** Id of the tool it was learned through */
  via?: string
  /** Id of the memory it replaces – that one turns outdated */
  replaces?: string
  outdated?: boolean
  related?: string[]
  /** When it was learned, ms */
  learned?: number
  uses?: number
  disabled?: boolean
}

export interface MemoryTool {
  id: string
  name: string
  /** Iconify name of its logo */
  logo?: string
  /** CSS color of the logo */
  color?: string
  access?: string
  scope?: string
  note?: string
  /** When it was last used, ms */
  used?: number
  calls?: number
  disabled?: boolean
}

export interface MemoryAgent {
  id: string
  name: string
  subtitle?: string
  /** Iconify name; the pixel mark when left out */
  logo?: string
}

export type MemoryKind = 'memory' | 'tool'

/** Design canvas: six spots a side, filled from the middle out */
export const CANVAS = { w: 760, h: 592 }
export const CARD = { w: 208, h: 74 }
export const AGENT = { x: 268, y: 246, w: 224, h: 100 }
const SPOTS_LEFT = [
  { x: 139, y: 4 },
  { x: 39, y: 112 },
  { x: 6, y: 208 },
  { x: 6, y: 310 },
  { x: 39, y: 406 },
  { x: 139, y: 514 },
]
/** Spot index for the n-th card */
export const FILL_ORDER = [2, 3, 1, 4, 0, 5]
const PORT_Y = [264, 285, 307, 328]

/** `path` runs from the agent's port out to the card */
export interface Spot { x: number, y: number, path: [number, number][], port: [number, number], edge: 'top' | 'bottom' | 'side' }

function leftSpot(i: number): Spot {
  const s = SPOTS_LEFT[i]!
  const cx = s.x + CARD.w / 2
  const r = s.x + CARD.w
  const cy = s.y + CARD.h / 2
  const px = AGENT.x + 20
  const side = (y: number, bend: number): Spot => ({ ...s, edge: 'side', port: [AGENT.x, y], path: [[AGENT.x, y], [bend, y], [bend, cy], [r, cy]] })
  switch (i) {
    case 0: return { ...s, edge: 'top', port: [px, AGENT.y], path: [[px, AGENT.y], [px, 92], [cx, 92], [cx, s.y + CARD.h]] }
    case 1: return side(PORT_Y[0]!, 258)
    case 2: return side(PORT_Y[1]!, 241)
    case 3: return side(PORT_Y[2]!, 241)
    case 4: return side(PORT_Y[3]!, 258)
    default: return { ...s, edge: 'bottom', port: [px, AGENT.y + AGENT.h], path: [[px, AGENT.y + AGENT.h], [px, CANVAS.h - 92], [cx, CANVAS.h - 92], [cx, s.y]] }
  }
}
const mirror = (s: Spot): Spot => ({
  x: CANVAS.w - s.x - CARD.w,
  y: s.y,
  edge: s.edge,
  port: [CANVAS.w - s.port[0], s.port[1]],
  path: s.path.map(([x, y]) => [CANVAS.w - x, y] as [number, number]),
})

export const LEFT = SPOTS_LEFT.map((_, i) => leftSpot(i))
export const RIGHT = LEFT.map(mirror)

/** An orthogonal path with rounded corners */
export function roundPath(pts: [number, number][], r = 8) {
  let d = `M${pts[0]![0]},${pts[0]![1]}`
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i]!
    const next = pts[i + 1]
    if (!next) { d += ` L${x},${y}`; break }
    const [px, py] = pts[i - 1]!
    const lin = Math.min(r, Math.hypot(x - px, y - py) / 2)
    const lout = Math.min(r, Math.hypot(next[0] - x, next[1] - y) / 2)
    const ux = Math.sign(x - px)
    const uy = Math.sign(y - py)
    const vx = Math.sign(next[0] - x)
    const vy = Math.sign(next[1] - y)
    d += ` L${x - ux * lin},${y - uy * lin} Q${x},${y} ${x + vx * lout},${y + vy * lout}`
  }
  return d
}

const EXT_LOGO: Record<string, [string, string]> = {
  doc: ['i-selfhst-microsoft-word-2018', 'currentColor'],
  docx: ['i-selfhst-microsoft-word-2018', 'currentColor'],
  xls: ['i-selfhst-microsoft-excel-2018', 'currentColor'],
  xlsx: ['i-selfhst-microsoft-excel-2018', 'currentColor'],
  csv: ['i-lucide-file-spreadsheet', '#1d6f42'],
  pdf: ['i-selfhst-adobe-acrobat', 'currentColor'],
  fig: ['i-logos-figma', 'currentColor'],
  md: ['i-logos-markdown', 'currentColor'],
  txt: ['i-lucide-file-text', 'currentColor'],
  png: ['i-lucide-image', '#7c3aed'],
  jpg: ['i-lucide-image', '#7c3aed'],
}
const KIND_LOGO: Record<string, [string, string]> = {
  chat: ['i-lucide-messages-square', '#1ea7fd'],
  email: ['i-lucide-mail', '#ea4335'],
  link: ['i-lucide-link', 'currentColor'],
}
export function artifactLogo(a: MemoryArtifact): [string, string] {
  if (a.logo) return [a.logo, 'currentColor']
  if (a.kind && KIND_LOGO[a.kind]) return KIND_LOGO[a.kind]!
  const ext = a.name.split('.').pop()?.toLowerCase() ?? ''
  return EXT_LOGO[ext] ?? ['i-lucide-file', 'currentColor']
}
export function artifactKind(a: MemoryArtifact) {
  if (a.kind) return a.kind.charAt(0).toUpperCase() + a.kind.slice(1)
  const ext = a.name.split('.').pop()?.toLowerCase()
  return ext && ext !== a.name.toLowerCase() ? `${ext.toUpperCase()} file` : 'File'
}

export const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

export function ago(ms: number, now: number) {
  const s = Math.max(0, (now - ms) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)}m ago`
  if (s < 86400) return `${Math.round(s / 3600)}h ago`
  return `${Math.round(s / 86400)}d ago`
}
export const defaultFormatDate = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
