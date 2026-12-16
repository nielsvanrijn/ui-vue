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
export const CANVAS = { w: 788, h: 584 }
export const CARD = { w: 208, h: 74 }
export const AGENT = { x: 282, y: 242, w: 224, h: 100 }
const SPOTS_LEFT = [
  { x: 153, y: 0 },
  { x: 53, y: 108 },
  { x: 20, y: 204 },
  { x: 20, y: 306 },
  { x: 53, y: 402 },
  { x: 153, y: 510 },
]
/** Spot index for the n-th card */
export const FILL_ORDER = [2, 3, 1, 4, 0, 5]
const PORT_Y = [259, 281, 303, 324]

export interface Spot { x: number, y: number, path: [number, number][], port: [number, number], edge: 'top' | 'bottom' | 'side' }

function leftSpot(i: number): Spot {
  const s = SPOTS_LEFT[i]!
  const cx = s.x + CARD.w / 2
  const r = s.x + CARD.w
  const cy = s.y + CARD.h / 2
  switch (i) {
    case 0: return { ...s, edge: 'top', port: [302, AGENT.y], path: [[cx, s.y + CARD.h], [cx, 88], [302, 88], [302, AGENT.y]] }
    case 1: return { ...s, edge: 'side', port: [AGENT.x, PORT_Y[0]!], path: [[r, cy], [272, cy], [272, PORT_Y[0]!], [AGENT.x, PORT_Y[0]!]] }
    case 2: return { ...s, edge: 'side', port: [AGENT.x, PORT_Y[1]!], path: [[r, cy], [255, cy], [255, PORT_Y[1]!], [AGENT.x, PORT_Y[1]!]] }
    case 3: return { ...s, edge: 'side', port: [AGENT.x, PORT_Y[2]!], path: [[r, cy], [255, cy], [255, PORT_Y[2]!], [AGENT.x, PORT_Y[2]!]] }
    case 4: return { ...s, edge: 'side', port: [AGENT.x, PORT_Y[3]!], path: [[r, cy], [272, cy], [272, PORT_Y[3]!], [AGENT.x, PORT_Y[3]!]] }
    default: return { ...s, edge: 'bottom', port: [302, AGENT.y + AGENT.h], path: [[cx, s.y], [cx, 496], [302, 496], [302, AGENT.y + AGENT.h]] }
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
export function roundPath(pts: [number, number][], r = 7) {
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
  doc: ['i-selfhst-microsoft-word', 'currentColor'],
  docx: ['i-selfhst-microsoft-word', 'currentColor'],
  xls: ['i-selfhst-microsoft-excel', 'currentColor'],
  xlsx: ['i-selfhst-microsoft-excel', 'currentColor'],
  csv: ['i-lucide-file-spreadsheet', '#1d6f42'],
  pdf: ['i-selfhst-adobe-acrobat', 'currentColor'],
  fig: ['i-logos-figma', 'currentColor'],
  md: ['i-lucide-file-text', 'currentColor'],
  txt: ['i-lucide-file-text', 'currentColor'],
  png: ['i-lucide-image', '#7c3aed'],
  jpg: ['i-lucide-image', '#7c3aed'],
}
const KIND_LOGO: Record<string, [string, string]> = {
  chat: ['i-lucide-message-circle', '#1ea7fd'],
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
