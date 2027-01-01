export interface TreemapNode {
  /** Unique in the tree and stable, so a tile that survives a data change morphs to its new size */
  id: string
  label: string
  /** Size of a leaf; a branch is the sum of its children */
  value?: number
  /** Second measure for the shading, such as growth. A branch uses the size weighted mean of its children */
  color?: number
  children?: TreemapNode[]
}

export interface Flat {
  id: string
  label: string
  value: number
  color?: number
  depth: number
  parent?: string
  children: string[]
  /** Labels from the top level down; the root has only its own */
  path: string[]
  /** Index of its top level branch, -1 for the root */
  branch: number
}

export interface Rect { x: number, y: number, w: number, h: number }

const GAP = 2
const PAD = 3
const HEADER = 22

export function flatten(root: TreemapNode) {
  const flat = new Map<string, Flat>()
  const visit = (node: TreemapNode, depth: number, parent: string | undefined, above: string[], branch: number) => {
    const kids = node.children ?? []
    const path = [...above, node.label]
    let value = 0
    let weighted = 0
    let colored = 0
    if (kids.length) {
      kids.forEach((kid, i) => {
        const r = visit(kid, depth + 1, node.id, depth ? path : [], depth ? branch : i)
        value += r.value
        weighted += r.weighted
        colored += r.colored
      })
    }
    else {
      value = Math.max(0, node.value ?? 0)
      if (node.color !== undefined && Number.isFinite(node.color)) {
        weighted = node.color * value
        colored = value
      }
    }
    flat.set(node.id, { id: node.id, label: node.label, value, color: colored ? weighted / colored : undefined, depth, parent, children: kids.map(k => k.id), path, branch })
    return { value, weighted, colored }
  }
  visit(root, 0, undefined, [], -1)
  return flat
}

/** Rows of tiles along the short side; a row closes when one more tile would worsen its worst aspect ratio */
function squarify(nodes: Flat[], rect: Rect, out: Map<string, Rect>) {
  for (const n of nodes) out.set(n.id, { x: rect.x, y: rect.y, w: 0, h: 0 })
  const list = nodes.filter(n => n.value > 0).sort((a, b) => b.value - a.value)
  const total = list.reduce((sum, n) => sum + n.value, 0)
  if (!total || rect.w <= 0 || rect.h <= 0) return
  const scale = (rect.w * rect.h) / total
  const areas = list.map(n => n.value * scale)
  let { x, y, w, h } = rect
  let i = 0
  while (i < list.length) {
    const side = Math.min(w, h)
    // Sorted, so the first of a row is its largest and the last its smallest
    const worst = (sum: number, last: number) => Math.max((side * side * areas[i]!) / (sum * sum), (sum * sum) / (side * side * last))
    let sum = areas[i]!
    let j = i + 1
    while (j < list.length && worst(sum + areas[j]!, areas[j]!) <= worst(sum, areas[j - 1]!)) sum += areas[j++]!
    const across = w >= h
    const thick = sum / side
    let at = across ? y : x
    for (let k = i; k < j; k++) {
      const long = areas[k]! / thick
      out.set(list[k]!.id, across ? { x, y: at, w: thick, h: long } : { x: at, y, w: long, h: thick })
      at += long
    }
    if (across) {
      x += thick
      w -= thick
    }
    else {
      y += thick
      h -= thick
    }
    i = j
  }
}

/** Where every descendant lies when `focus` fills the view: each branch holds its children under a header */
export function layoutFrom(flat: Map<string, Flat>, focus: string, view: Rect) {
  const out = new Map<string, Rect>()
  const nest = (id: string, rect: Rect) => {
    const nodes = flat.get(id)!.children.map(c => flat.get(c)!)
    if (!nodes.length) return
    const placed = new Map<string, Rect>()
    squarify(nodes, rect, placed)
    for (const [child, r] of placed) {
      const tile = { x: r.x + GAP / 2, y: r.y + GAP / 2, w: Math.max(0, r.w - GAP), h: Math.max(0, r.h - GAP) }
      const top = tile.h > 48 && tile.w > 64 ? HEADER : PAD
      out.set(child, tile)
      nest(child, { x: tile.x + PAD, y: tile.y + top, w: Math.max(0, tile.w - PAD * 2), h: Math.max(0, tile.h - top - PAD) })
    }
  }
  nest(focus, view)
  return out
}

/** The map that carries `from` onto `to`, applied to `r` */
export function carry(r: Rect, from: Rect, to: Rect): Rect {
  const sx = to.w / (from.w || 1)
  const sy = to.h / (from.h || 1)
  return { x: to.x + (r.x - from.x) * sx, y: to.y + (r.y - from.y) * sy, w: r.w * sx, h: r.h * sy }
}

type Way = [x: number, y: number]
const middle = (r: Rect): Way => [r.x + r.w / 2, r.y + r.h / 2]

/** The closest tile in a direction; straight ahead counts for more than sideways */
export function neighbour(from: string, [dx, dy]: Way, ids: string[], layout: Map<string, Rect>) {
  const [ox, oy] = middle(layout.get(from)!)
  let best: string | undefined
  let least = Infinity
  for (const id of ids) {
    const [x, y] = middle(layout.get(id)!)
    const along = (x - ox) * dx + (y - oy) * dy
    const far = along + Math.abs((x - ox) * dy - (y - oy) * dx) * 1.5
    if (id === from || along <= 1 || far >= least) continue
    least = far
    best = id
  }
  return best
}
