export interface CursorAgent {
  id: string
  name: string
  /** Ink for pointer, selections and suggestions – without it all agents share one near-black ink */
  color?: string
  /** Iconify name */
  avatar?: string
  /** Fill of the face while you follow it */
  tint?: string
  cost?: number
}

export type DocBlockKind = 'title' | 'heading' | 'paragraph' | 'item' | 'code' | 'image' | 'table'
export type CellTone = 'neutral' | 'info' | 'success' | 'warning' | 'error'

export interface DocBlock {
  id: string
  kind?: DocBlockKind
  text?: string
  /** Images: share of the page width, 0–1 */
  width?: number
  /** Images: width / height */
  ratio?: number
  float?: 'left' | 'right'
  loading?: boolean
  src?: string
  alt?: string
  /** Tables: rows of cells, the first row is the header */
  rows?: DocBlock[][]
  /** Table cells: show as a status pill */
  tone?: CellTone
}

export interface AgentCursor {
  /** A block id, or a comment id */
  block: string
  /** Character offset; inside a suggestion when `in` is set */
  at?: number
  /** A suggestion id – `at` counts in its insert text */
  in?: string
  /** Selected characters from `at` on */
  select?: number
  /** Images: where the pointer holds it */
  point?: 'corner' | 'center'
  doing?: string
  typing?: boolean
}

export interface DocComment {
  id: string
  agent: string
  block: string
  at?: number
  /** Along the page, 0–1, when there is no `at` */
  x?: number
  /** Extra px down */
  y?: number
  text: string
  open?: boolean
}

export interface DocSuggestion {
  id: string
  agent: string
  block: string
  at: number
  remove?: string
  insert?: string
  note?: string
}

export type Piece =
  | { kind: 'text', text: string, sel?: string }
  | { kind: 'caret', agent: string }
  | { kind: 'pin', comment: string }
  | { kind: 'sug', id: string, agent: string, del: Piece[], ins: Piece[] }

interface Mark { at: number, piece: Piece }
interface Sel { from: number, to: number, agent: string }

/** Splits [from, to) – or [from, to] with `closed` – at marks and selection edges */
function run(text: string, from: number, to: number, marks: Mark[], sels: Sel[], closed: boolean, used = new Set<Mark>()): Piece[] {
  const inRange = (at: number) => at >= from && (closed ? at <= to : at < to)
  const cuts = new Set([from, to])
  for (const m of marks) if (inRange(m.at)) cuts.add(m.at)
  for (const s of sels) {
    if (s.from > from && s.from < to) cuts.add(s.from)
    if (s.to > from && s.to < to) cuts.add(s.to)
  }
  const points = [...cuts].sort((a, b) => a - b)
  const out: Piece[] = []
  points.forEach((p, i) => {
    for (const m of marks) {
      if (m.at !== p || !inRange(p) || used.has(m)) continue
      used.add(m)
      out.push(m.piece)
    }
    const next = points[i + 1]
    if (next == null || next <= p) return
    const sel = sels.find(s => s.from <= p && s.to >= next)
    out.push({ kind: 'text', text: text.slice(p, next), sel: sel?.agent })
  })
  return out
}

/** The block's text as pieces: plain runs, suggestions, carets, selections and comment pins */
export function piecesOf(block: DocBlock, suggestions: DocSuggestion[], cursors: Record<string, AgentCursor | null | undefined>, comments: DocComment[]): Piece[] {
  const text = block.text ?? ''
  const marks: Mark[] = []
  const sels: Sel[] = []
  const inner = new Map<string, { marks: Mark[], sels: Sel[] }>()
  for (const [agent, c] of Object.entries(cursors)) {
    if (!c || c.at == null) continue
    const end = c.at + (c.select ?? 0)
    if (c.in) {
      const bag = inner.get(c.in) ?? { marks: [], sels: [] }
      bag.marks.push({ at: end, piece: { kind: 'caret', agent } })
      if (c.select) bag.sels.push({ from: c.at, to: end, agent })
      inner.set(c.in, bag)
    } else if (c.block === block.id) {
      marks.push({ at: Math.min(end, text.length), piece: { kind: 'caret', agent } })
      if (c.select) sels.push({ from: c.at, to: end, agent })
    }
  }
  for (const c of comments) if (c.block === block.id && c.at != null) marks.push({ at: Math.min(c.at, text.length), piece: { kind: 'pin', comment: c.id } })

  const sugs = suggestions.filter(s => s.block === block.id).sort((a, b) => a.at - b.at)
  const out: Piece[] = []
  const used = new Set<Mark>()
  let pos = 0
  for (const s of sugs) {
    const end = s.at + (s.remove?.length ?? 0)
    if (s.at < pos || end > text.length) continue
    out.push(...run(text, pos, s.at, marks, sels, true, used))
    const del = run(text, s.at, end, marks.filter(m => m.at > s.at), sels, false, used)
    const bag = inner.get(s.id)
    const ins = s.insert ? run(s.insert, 0, s.insert.length, bag?.marks ?? [], bag?.sels ?? [], true) : (bag?.marks.map(m => m.piece) ?? [])
    out.push({ kind: 'sug', id: s.id, agent: s.agent, del, ins })
    pos = end
  }
  out.push(...run(text, pos, text.length, marks, sels, true, used))
  return out
}

/** Writes a suggestion into its block and moves the later suggestions in that block along */
export function acceptSuggestion(blocks: DocBlock[], suggestions: DocSuggestion[], id: string): { blocks: DocBlock[], suggestions: DocSuggestion[] } {
  const s = suggestions.find(x => x.id === id)
  if (!s) return { blocks, suggestions }
  const removed = s.remove?.length ?? 0
  const delta = (s.insert?.length ?? 0) - removed
  const write = (b: DocBlock): DocBlock => {
    if (b.id === s.block) {
      const text = b.text ?? ''
      return { ...b, text: text.slice(0, s.at) + (s.insert ?? '') + text.slice(s.at + removed) }
    }
    return b.rows ? { ...b, rows: b.rows.map(r => r.map(write)) } : b
  }
  return {
    blocks: blocks.map(write),
    suggestions: suggestions
      .filter(x => x.id !== id)
      .map(x => (x.block === s.block && x.at >= s.at + removed ? { ...x, at: x.at + delta } : x)),
  }
}

export function dollars(n: number) {
  return `$${n.toFixed(2)}`
}

/** Every block, table cells included */
export function* allBlocks(blocks: DocBlock[]): Generator<DocBlock> {
  for (const b of blocks) {
    yield b
    if (b.rows) for (const r of b.rows) yield* allBlocks(r)
  }
}
