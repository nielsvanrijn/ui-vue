export interface SankeyNode {
  id: string
  label: string
  /** Stage of the node, from 0; its distance from a source when left out */
  column?: number
}
export interface SankeyLink {
  source: string
  target: string
  value: number
}

/** `main` runs from stage to stage, `cross` along a stage, whichever way the diagram is turned */
export interface PlacedNode extends SankeyNode {
  column: number
  value: number
  main: number
  cross: number
  length: number
}
export interface PlacedLink extends SankeyLink {
  key: string
  /** Where it leaves its source and reaches its target */
  from: number
  to: number
  crossFrom: number
  crossTo: number
  length: number
}
export interface Flow {
  nodes: PlacedNode[]
  links: PlacedLink[]
  /** Start of every stage */
  stages: number[]
  /** What the first stage adds up to */
  total: number
}

export const THICK = 10
const GAP = 14
const LEAD = 4

/** The flows with a positive value between known nodes, added up per pair, and the stage of every node in them */
function connect(nodes: SankeyNode[], links: SankeyLink[]) {
  const known = new Map(nodes.map(n => [n.id, n]))
  const pairs = new Map<string, SankeyLink & { key: string }>()
  for (const { source, target, value } of links) {
    if (source === target || !known.has(source) || !known.has(target) || !(value > 0) || !Number.isFinite(value)) continue
    const key = `${source}>${target}`
    pairs.set(key, { key, source, target, value: value + (pairs.get(key)?.value ?? 0) })
  }
  const list = [...pairs.values()]
  const column = new Map(nodes.map(n => [n.id, Math.max(0, Math.round(n.column ?? 0))]))
  // Every round settles one more stage; a circle stops after as many rounds as there are nodes
  for (let round = 0, moved = true; moved && round < nodes.length; round++) {
    moved = false
    for (const l of list) {
      if (known.get(l.target)!.column !== undefined || column.get(l.target)! > column.get(l.source)!) continue
      column.set(l.target, column.get(l.source)! + 1)
      moved = true
    }
  }
  return { column, list: list.filter(l => column.get(l.target)! > column.get(l.source)!) }
}

/** Places the nodes against the far end of each stage, in their own order; `gutter` is kept free after the last stage */
export function createFlow(nodes: SankeyNode[], links: SankeyLink[], main: number, cross: number, gutter: number): Flow {
  const { column, list } = connect(nodes, links)
  const sum = (all: SankeyLink[]) => all.reduce((s, l) => s + l.value, 0)
  const placed: PlacedNode[] = nodes.map(n => ({
    ...n,
    column: column.get(n.id)!,
    value: Math.max(sum(list.filter(l => l.target === n.id)), sum(list.filter(l => l.source === n.id))),
    main: 0,
    cross: 0,
    length: 0,
  })).filter(n => n.value > 0)
  const last = Math.max(0, ...placed.map(n => n.column))
  const stages = Array.from({ length: last + 1 }, (_, i) => last ? ((main - THICK - gutter) / last) * i : 0)
  const byStage = stages.map((_, i) => placed.filter(n => n.column === i))
  const gap = Math.min(GAP, ...byStage.map(s => (cross * 0.4) / Math.max(1, s.length - 1)))
  const valueOf = (stage: PlacedNode[]) => stage.reduce((s, n) => s + n.value, 0)
  const unit = Math.max(0, Math.min(...byStage.filter(s => s.length).map(s => (cross - LEAD - gap * (s.length - 1)) / valueOf(s))))

  const order = new Map<string, number>()
  byStage.forEach((stage, i) => {
    let at = cross - valueOf(stage) * unit - gap * (stage.length - 1)
    stage.forEach((n, k) => {
      order.set(n.id, k)
      n.main = stages[i]!
      n.cross = at
      n.length = n.value * unit
      at += n.length + gap
    })
  })

  const byId = new Map(placed.map(n => [n.id, n]))
  const ends = list.map(l => ({ ...l, from: byId.get(l.source)!.main + THICK, to: byId.get(l.target)!.main, crossFrom: 0, crossTo: 0, length: l.value * unit }))
  for (const n of placed) {
    let out = n.cross
    let into = n.cross
    const along = (end: 'source' | 'target') => (a: PlacedLink, b: PlacedLink) => byId.get(a[end])!.column - byId.get(b[end])!.column || order.get(a[end])! - order.get(b[end])!
    for (const l of ends.filter(l => l.source === n.id).sort(along('target'))) {
      l.crossFrom = out
      out += l.length
    }
    for (const l of ends.filter(l => l.target === n.id).sort(along('source'))) {
      l.crossTo = into
      into += l.length
    }
  }
  return { nodes: placed, links: ends, stages, total: valueOf(byStage[0] ?? []) }
}

/** Keys of what can be read: a node or a link */
export const nodeKey = (id: string) => `n:${id}`
export const linkKey = (key: string) => `l:${key}`

/** The part (0 to 1) of every node and link that passes through one of them. A node mixes what reaches it */
export function trace({ nodes, links }: Flow, key: string) {
  const parts = new Map<string, number>()
  const valueOf = new Map(nodes.map(n => [n.id, n.value]))
  const start = links.find(l => linkKey(l.key) === key)
  if (start) parts.set(key, 1)
  const walk = (near: 'source' | 'target', far: 'source' | 'target', stages: PlacedNode[]) => {
    const through = new Map<string, number>()
    if (start) through.set(start[far], start.value / valueOf.get(start[far])!)
    for (const n of stages) {
      const part = nodeKey(n.id) === key ? 1 : through.get(n.id) ?? 0
      if (!part) continue
      parts.set(nodeKey(n.id), part)
      for (const l of links) {
        if (l[near] !== n.id) continue
        parts.set(linkKey(l.key), part)
        through.set(l[far], (through.get(l[far]) ?? 0) + (part * l.value) / valueOf.get(l[far])!)
      }
    }
  }
  const stages = [...nodes].sort((a, b) => a.column - b.column)
  walk('source', 'target', stages)
  walk('target', 'source', stages.reverse())
  return parts
}

/** A band of even width between two stages */
export function bandPath(upright: boolean, from: number, a: number, to: number, b: number, length: number) {
  const at = (main: number, cross: number) => upright ? `${cross.toFixed(2)},${main.toFixed(2)}` : `${main.toFixed(2)},${cross.toFixed(2)}`
  const mid = (from + to) / 2
  return `M${at(from, a)}C${at(mid, a)} ${at(mid, b)} ${at(to, b)}L${at(to, b + length)}C${at(mid, b + length)} ${at(mid, a + length)} ${at(from, a + length)}Z`
}
