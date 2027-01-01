export interface SunburstNode {
  /** Unique in the whole tree; keeps an arc's identity between datasets */
  id: string
  label: string
  /** Of a leaf; a branch is worth the sum of its children */
  value?: number
  children?: SunburstNode[]
}

/** A node with its place in the whole: `start` and `end` in turns, `depth` from the root */
export interface Part {
  id: string
  label: string
  value: number
  depth: number
  start: number
  end: number
  /** Index of its top level branch */
  branch: number
  /** Levels below it */
  height: number
  parent?: Part
  children: Part[]
}

/** Lays the tree out around one turn, parts without a value left out. Returns every part, the root first */
export function divide(root: SunburstNode): Part[] {
  const all: Part[] = []
  const make = (node: SunburstNode, depth: number, branch: number, parent?: Part): Part => {
    const part: Part = { id: node.id, label: node.label, value: 0, depth, start: 0, end: 0, branch, height: 0, parent, children: [] }
    const own = all.length
    all.push(part)
    if (node.children?.length) {
      part.children = node.children.map((child, i) => make(child, depth + 1, depth ? branch : i, part)).filter(c => c.value > 0)
      part.value = part.children.reduce((sum, c) => sum + c.value, 0)
      part.height = part.children.length ? 1 + Math.max(...part.children.map(c => c.height)) : 0
    }
    else if (node.value && node.value > 0 && Number.isFinite(node.value)) part.value = node.value
    if (parent && !part.value) all.length = own
    return part
  }
  const top = make(root, 0, 0)
  const spread = (part: Part, start: number, end: number) => {
    part.start = start
    part.end = end
    let at = start
    for (const c of part.children) {
      const to = at + (c.value / part.value) * (end - start)
      spread(c, at, to)
      at = to
    }
  }
  spread(top, 0, 1)
  return all
}

/** From the root down to a part, both included */
export function pathTo(part: Part | undefined): Part[] {
  return part ? [...pathTo(part.parent), part] : []
}

const TAU = Math.PI * 2
/** Half the gap between two arcs, in px */
const GAP = 1

/** An arc with an even gap on every side; empty when nothing is left between the gaps */
export function arcPath(c: number, start: number, end: number, inner: number, outer: number) {
  const r = inner + GAP
  const R = outer - GAP
  const from = start * TAU
  const to = end * TAU
  const a = Math.asin(GAP / r)
  const b = Math.asin(GAP / R)
  if (R - r < 1 || to - from <= a * 2) return ''
  const at = (angle: number, far: number) => `${(c + far * Math.sin(angle)).toFixed(2)} ${(c - far * Math.cos(angle)).toFixed(2)}`
  const large = (gap: number) => to - from - gap * 2 > Math.PI ? 1 : 0
  return `M${at(from + b, R)}A${R.toFixed(2)} ${R.toFixed(2)} 0 ${large(b)} 1 ${at(to - b, R)}L${at(to - a, r)}A${r.toFixed(2)} ${r.toFixed(2)} 0 ${large(a)} 0 ${at(from + a, r)}Z`
}
