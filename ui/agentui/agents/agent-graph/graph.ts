export type GraphNodeKind = 'agent' | 'tool' | 'user'
export type GraphNodeStatus = 'idle' | 'working' | 'waiting' | 'error' | 'done'

export interface GraphNode {
  id: string
  name: string
  kind: GraphNodeKind
  /** Shorter label for narrow containers */
  short?: string
  /** Iconify name – defaults to the initials (a person for the user) */
  icon?: string
  /** The model, or what a tool is */
  detail?: string
  status?: GraphNodeStatus
  /** What it is doing right now */
  doing?: string
  cost?: number
  /** The agent in the middle – defaults to the first agent */
  lead?: boolean
  /** Pin a tool or person here, as fractions of the graph's width and height, instead of the automatic place */
  at?: { x: number, y: number }
}

export interface GraphCall {
  id: string
  from: string
  to: string
  /** Epoch ms */
  at: number
  status?: 'pending' | 'ok' | 'error'
  label?: string
  ms?: number
}

export interface Placed {
  node: GraphNode
  x: number
  y: number
  size: number
  ring: 'lead' | 'inner' | 'outer'
}

export interface Point { x: number, y: number }

export function initials(name: string) {
  return name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()
}

const r1 = (n: number) => Math.round(n * 10) / 10

/** The lead in the middle, agents on an inner ring, tools and people spread round an outer ellipse – each turned towards whom it talks to */
export function place(nodes: GraphNode[], links: [string, string][], w: number, h: number, narrow: boolean): Map<string, Placed> {
  const out = new Map<string, Placed>()
  const cx = w / 2
  const cy = h / 2
  const lead = nodes.find(n => n.kind === 'agent' && n.lead) ?? nodes.find(n => n.kind === 'agent')
  const s = narrow ? 0.82 : 1
  if (lead) out.set(lead.id, { node: lead, x: cx, y: cy, size: 56 * s, ring: 'lead' })

  // The other agents round the lead, clockwise from the top right
  const agents = nodes.filter(n => n.kind === 'agent' && n !== lead)
  const rx = (narrow ? 0.2 : 0.127) * w * Math.SQRT2
  const ry = (narrow ? 0.2 : 0.1463) * h * Math.SQRT2
  agents.forEach((a, i) => {
    const angle = -Math.PI / 4 + (i * Math.PI * 2) / agents.length
    // Tenths of a pixel: server and browser trig may differ in the last digit
    out.set(a.id, { node: a, x: r1(cx + Math.cos(angle) * rx), y: r1(cy + Math.sin(angle) * ry), size: 46 * s, ring: 'inner' })
  })

  const outer = nodes.filter(n => n.kind !== 'agent')
  const ox = narrow ? w * 0.42 : w * 0.414
  const oy = narrow ? h * 0.36 : h * 0.37
  const peersOf = (id: string) => links.filter(([a, b]) => a === id || b === id).map(([a, b]) => out.get(a === id ? b : a)).filter((p): p is Placed => !!p)
  // Each wants the angle of whom it talks to; then they push apart along the ellipse
  const TAU = Math.PI * 2
  const items = outer.filter(n => !n.at).map((n, i) => {
    const peers = peersOf(n.id)
    const mx = peers.length ? peers.reduce((t, p) => t + p.x - cx, 0) / peers.length : 0
    const my = peers.length ? peers.reduce((t, p) => t + p.y - cy, 0) / peers.length : 1
    return { n, peers, a: (Math.atan2(my / oy, mx / ox) + TAU) % TAU, i }
  }).sort((p, q) => p.a - q.a || Number(p.n.kind === 'user') - Number(q.n.kind === 'user') || p.i - q.i)
  const gap = Math.min(TAU / Math.max(outer.length, 1), Math.PI * 0.2)
  for (let k = 0; k < 80 && items.length > 1; k++) {
    for (let j = 0; j < items.length; j++) {
      const p = items[j]!
      const q = items[(j + 1) % items.length]!
      const d = (q.a - p.a + TAU) % TAU
      if (d < gap) {
        const push = (gap - d) / 2
        p.a = (p.a - push + TAU) % TAU
        q.a = (q.a + push) % TAU
      }
    }
  }
  for (const { n, peers, a } of items) {
    let x = r1(cx + Math.cos(a) * ox)
    let y = r1(cy + Math.sin(a) * oy)
    // Close to a peer's row (at the sides) or column (at top and bottom): line up, so the link runs straight
    const row = Math.abs(Math.cos(a)) > 0.55 && peers.find(p => p.ring !== 'outer' && Math.abs(p.y - y) < h * 0.16)
    const col = Math.abs(Math.sin(a)) > 0.85 && peers.find(p => p.ring !== 'outer' && Math.abs(p.x - x) < w * 0.08)
    if (row) y = row.y
    else if (col) x = col.x
    // Leave room for the label above or below
    out.set(n.id, { node: n, x, y: Math.min(Math.max(y, 46), h - 56), size: 34 * s, ring: 'outer' })
  }
  for (const n of outer) {
    if (n.at) out.set(n.id, { node: n, x: r1(n.at.x * w), y: r1(n.at.y * h), size: 34 * s, ring: 'outer' })
  }
  // Narrow: pinned spots can land on an agent's name, so such nodes step above or below it
  if (narrow) {
    const agentsPlaced = [...out.values()].filter(p => p.ring !== 'outer')
    for (const p of out.values()) {
      if (p.ring !== 'outer') continue
      for (const q of agentsPlaced) {
        const top = q.y - q.size / 2
        const bottom = q.y + q.size / 2 + 20
        if (Math.abs(p.x - q.x) < 62 && p.y + 30 > top && p.y - 14 < bottom)
          p.y = Math.min(Math.max(p.y < q.y ? top - 40 : bottom + 26, 24), h - 34)
      }
    }
  }
  return out
}

/** Orthogonal route with one rounded corner: along y first when `vertical`, else along x */
export function route(a: Point, b: Point, r = 8, vertical = false) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  if (Math.abs(dx) < 1 || Math.abs(dy) < 1) return `M${a.x} ${a.y}L${b.x} ${b.y}`
  const k = Math.min(r, Math.abs(dx) / 2, Math.abs(dy) / 2)
  const sx = Math.sign(dx)
  const sy = Math.sign(dy)
  if (vertical) return `M${a.x} ${a.y}L${a.x} ${r1(b.y - sy * k)}Q${a.x} ${b.y} ${r1(a.x + sx * k)} ${b.y}L${b.x} ${b.y}`
  return `M${a.x} ${a.y}L${r1(b.x - sx * k)} ${a.y}Q${b.x} ${a.y} ${b.x} ${r1(a.y + sy * k)}L${b.x} ${b.y}`
}

/** Walks a path made by `route` without asking the browser, which would settle the page's styles first */
export function sampler(d: string) {
  const [ax, ay, ...n] = d.match(/-?[\d.]+/g)!.map(Number) as [number, number, ...number[]]
  const pts: [number, number][] = [[ax, ay], [n[0]!, n[1]!]]
  if (n.length > 2) {
    const [x0, y0, cx, cy, x1, y1, bx, by] = n as [number, number, number, number, number, number, number, number]
    for (let k = 1; k <= 12; k++) {
      const t = k / 12
      const u = 1 - t
      pts.push([u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1])
    }
    pts.push([bx, by])
  }
  const sums = [0]
  for (let i = 1; i < pts.length; i++) sums.push(sums[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]))
  const length = sums.at(-1)!
  return { length, at(u: number): [number, number] {
    let i = 1
    while (i < pts.length - 1 && sums[i]! < u) i++
    const [a, b] = [pts[i - 1]!, pts[i]!]
    const k = Math.min(1, Math.max(0, (u - sums[i - 1]!) / (sums[i]! - sums[i - 1]! || 1)))
    return [r1(a[0] + (b[0] - a[0]) * k), r1(a[1] + (b[1] - a[1]) * k)]
  } }
}

export function dollars(n: number) {
  return `$${n.toFixed(2)}`
}
