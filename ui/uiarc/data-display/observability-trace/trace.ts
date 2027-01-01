export interface TraceSpan {
  id: string
  name: string
  /** Id of the service that does the work */
  service: string
  /** Id of the span that called it */
  parent?: string
  /** Milliseconds */
  start: number
  duration: number
  /** `true`, or a short text for the badge such as "504" */
  error?: boolean | string
  /** The span to point out; by default the one with the most time of its own */
  slow?: boolean
}

export interface TraceService {
  id: string
  label: string
  /** Iconify name, path data on a 24 by 24 canvas, or an image URL */
  icon?: string
  color?: string
  /** Text of the tag on hover */
  detail?: string
}

export const SPANS: TraceSpan[] = [
  { id: 'root', name: 'GET /trips/142', service: 'gateway', start: 0, duration: 876 },
  { id: 'session', name: 'session.read', service: 'session', parent: 'root', start: 14, duration: 48 },
  { id: 'trip', name: 'trip.load', service: 'trips', parent: 'root', start: 70, duration: 792 },
  { id: 'seats', name: 'seats.count', service: 'seats', parent: 'trip', start: 88, duration: 112 },
  { id: 'query', name: 'SELECT seats', service: 'postgres', parent: 'seats', start: 104, duration: 66 },
  { id: 'route', name: 'maps.route', service: 'maps', parent: 'trip', start: 216, duration: 541 },
  { id: 'weather', name: 'weather.get', service: 'weather', parent: 'trip', start: 770, duration: 82, error: '504' },
]

export const SERVICES: TraceService[] = [
  { id: 'gateway', label: 'Gateway', icon: 'i-hugeicons-globe-02', detail: 'Edge gateway, takes the request' },
  { id: 'session', label: 'Session', icon: 'i-hugeicons-square-lock-01' },
  { id: 'trips', label: 'Trips', icon: 'i-hugeicons-bus-01' },
  { id: 'seats', label: 'Seats', icon: 'i-hugeicons-chair-01' },
  { id: 'postgres', label: 'Postgres', icon: 'i-hugeicons-database' },
  { id: 'maps', label: 'Maps', icon: 'i-logos-google-maps', detail: 'Draws the route with Google Maps' },
  { id: 'weather', label: 'Weather', icon: 'i-hugeicons-sun-cloud-02', detail: 'Forecast on arrival, fails with 504' },
]

/* ---- The story, in milliseconds from the start of the sweep ---- */

/** The next trace starts this long before its sweep */
export const LEAD = 500
export const SWEEP = 4600
export const CYCLE = 9450
/** A moment with everything in place */
export const SETTLED = 6500
/** The slow span and its path light up */
const POINT = SWEEP + 250
const LEAVE = 7860
const HOP = 500

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const ramp = (t: number, from: number, ms: number) => clamp((t - from) / ms)
const smooth = (p: number) => p * p * (3 - 2 * p)
const out = (p: number) => 1 - (1 - p) ** 3
const back = (p: number) => 1 - 2.2 * (1 - p) ** 3 + 1.2 * (1 - p) ** 2

/** Share of the sweep in which it gathers speed, and again loses it */
const SOFT = 0.14
const PACE = 1 / (1 - SOFT)
/** Share of the trace the playhead has passed */
export function sweepAt(t: number) {
  const u = clamp(t / SWEEP)
  if (u < SOFT) return PACE * u * u / (2 * SOFT)
  if (u > 1 - SOFT) return 1 - PACE * (1 - u) ** 2 / (2 * SOFT)
  return PACE * (u - SOFT / 2)
}
/** When the playhead gets to a share of the trace */
function momentOf(share: number) {
  const edge = PACE * SOFT / 2
  const u = share < edge ? Math.sqrt(2 * SOFT * share / PACE) : share > 1 - edge ? 1 - Math.sqrt(2 * SOFT * (1 - share) / PACE) : share / PACE + SOFT / 2
  return u * SWEEP
}

const pointed = (t: number) => smooth(ramp(t, POINT, 500))
/** 1 while the trace is on show, 0 once it has made room for the next */
export const stayAt = (t: number) => t < 0 ? ramp(t, -LEAD, 300) : 1 - smooth(ramp(t, LEAVE, 680))
export const headAt = (t: number) => ramp(t, -150, 200) * (1 - ramp(t, SWEEP, 350))
const litPath = (t: number) => pointed(t) * (1 - smooth(ramp(t, LEAVE, 680))) ** 2

export interface Row extends TraceSpan {
  index: number
  depth: number
  /** Row of the parent, or -1 */
  above: number
  from: number
  to: number
  /** Where the bar starts and ends, as a share of the trace */
  a: number
  b: number
}

export function rowAt(row: Row, slow: boolean, t: number) {
  const enter = out(ramp(t, row.from - 140, 300))
  const leave = smooth(ramp(t, LEAVE + row.index * 35, 430))
  const stay = 1 - smooth(ramp(t, LEAVE, 680))
  const failed = row.error ? ramp(t, row.to, 250) : 0
  const running = smooth(ramp(t, row.from, 160)) * (1 - ramp(t, row.to, 400)) * (1 - failed)
  const quiet = slow || row.error ? 1 : 1 - 0.32 * pointed(t) * stay
  return {
    opacity: enter * (1 - leave) * quiet,
    shift: -6 * (1 - enter + leave),
    live: t >= row.from && t < row.to,
    running: slow ? Math.max(running, pointed(t) * stay) : running,
    failed,
    /** The duration beside the bar */
    text: out(ramp(t, row.to, 300)),
    chip: (slow ? pointed(t) : ramp(t, row.to, 120)) * stay,
    grow: 0.86 + 0.14 * back(slow ? ramp(t, POINT, 420) : ramp(t, row.to, 360)),
  }
}

export interface MapNode {
  id: string
  column: number
  /** Place from the top, in rows of leaves */
  lane: number
  arrive: number
  /** When its last span ends */
  end: number
  /** When its first span fails */
  fail: number
  onPath: boolean
}
export interface MapEdge { from: number, to: number, trips: number[], onPath: boolean }

export function nodeAt(node: MapNode, t: number) {
  const stay = 1 - smooth(ramp(t, LEAVE, 680))
  const active = ramp(t, node.arrive, 200) * (1 - ramp(t, Math.max(node.end, node.arrive + 300), 450))
  return {
    opacity: 0.42 + 0.58 * ramp(t, node.arrive, 300) * stay,
    ring: Math.max(active, node.onPath ? litPath(t) : 0),
    dot: ramp(t, node.fail, 300) * stay,
    grow: 0.6 + 0.4 * back(ramp(t, node.fail, 300)),
  }
}

export function edgeAt(edge: MapEdge, t: number) {
  let lit = edge.onPath ? litPath(t) : 0
  let drawn = lit ? 1 : 0
  let packet = 0
  let share = 0
  for (const start of edge.trips) {
    if (t < start) continue
    const along = (1 - Math.cos(Math.PI * ramp(t, start, HOP))) / 2
    const fresh = ramp(t, start, 120) * (1 - ramp(t, start + HOP + 150, 600))
    if (fresh > 0) {
      lit = Math.max(lit, fresh)
      // A later trip over the same edge keeps the line whole
      drawn = Math.max(drawn, along)
    }
    if (t < start + HOP) {
      share = along
      packet = ramp(t, start, 120) * (1 - ramp(t, start + HOP - 72, 72))
    }
  }
  return { lit, drawn, packet, share, seen: t >= edge.trips[0]! + HOP && t < LEAVE + 340 }
}

/** Orders the spans as a tree, times them, and derives the map of services from who calls whom */
export function readTrace(spans: TraceSpan[]) {
  const ids = new Set(spans.map(s => s.id))
  const under = new Map<string | undefined, TraceSpan[]>()
  for (const s of spans) {
    const parent = s.parent !== undefined && ids.has(s.parent) && s.parent !== s.id ? s.parent : undefined
    under.set(parent, [...under.get(parent) ?? [], s])
  }
  const first = Math.min(...spans.map(s => s.start), Infinity)
  const begin = Number.isFinite(first) ? first : 0
  const total = Math.max(...spans.map(s => s.start + s.duration), begin) - begin || 1

  const rows: Row[] = []
  const walk = (parent: string | undefined, depth: number, above: number) => {
    for (const s of [...under.get(parent) ?? []].sort((x, y) => x.start - y.start)) {
      const a = (s.start - begin) / total
      const b = Math.min(1, a + s.duration / total)
      const index = rows.length
      rows.push({ ...s, index, depth, above, a, b, from: momentOf(a), to: momentOf(b) })
      walk(s.id, depth + 1, index)
    }
  }
  walk(undefined, 0, -1)

  /** Time of a span that none of its children account for */
  const own = (s: TraceSpan) => {
    let at = s.start
    let busy = 0
    for (const c of [...under.get(s.id) ?? []].sort((x, y) => x.start - y.start)) {
      const to = Math.min(c.start + c.duration, s.start + s.duration)
      busy += Math.max(0, to - Math.max(at, c.start))
      at = Math.max(at, to)
    }
    return s.duration - busy
  }
  const slow = rows.find(r => r.slow) ?? rows.filter(r => !r.error).sort((x, y) => own(y) - own(x))[0]

  const nodes: MapNode[] = []
  const edges: MapEdge[] = []
  const calls = new Map<number, number[]>()
  for (const r of rows) {
    const from = r.above < 0 ? -1 : nodes.findIndex(n => n.id === rows[r.above]!.service)
    let at = nodes.findIndex(n => n.id === r.service)
    const hop = from >= 0 && from !== at
    const arrive = r.from + (hop ? HOP : 0)
    if (at < 0) {
      at = nodes.length
      nodes.push({ id: r.service, column: from < 0 ? 0 : nodes[from]!.column + 1, lane: 0, arrive, end: r.to, fail: Infinity, onPath: false })
      calls.set(from, [...calls.get(from) ?? [], at])
    }
    const node = nodes[at]!
    node.arrive = Math.min(node.arrive, arrive)
    node.end = Math.max(node.end, r.to)
    if (r.error) node.fail = Math.min(node.fail, r.to)
    if (hop) {
      const edge = edges.find(e => e.from === from && e.to === at)
      if (edge) edge.trips.push(r.from)
      else edges.push({ from, to: at, trips: [r.from], onPath: false })
    }
  }
  edges.forEach(e => e.trips.sort((x, y) => x - y))
  let lanes = 0
  const settle = (i: number): number => {
    const next = (calls.get(i) ?? []).map(settle)
    return nodes[i]!.lane = next.length ? next.reduce((x, y) => x + y, 0) / next.length : lanes++
  }
  calls.get(-1)?.forEach(settle)

  for (let r = slow; r; r = r.above < 0 ? undefined : rows[r.above]) {
    const at = nodes.findIndex(n => n.id === r!.service)
    nodes[at]!.onPath = true
    const from = r.above < 0 ? -1 : nodes.findIndex(n => n.id === rows[r!.above]!.service)
    const edge = edges.find(e => e.from === from && e.to === at)
    if (edge) edge.onPath = true
  }
  return { rows, slow, nodes, edges, lanes, total, columns: Math.max(1, ...nodes.map(n => n.column + 1)) }
}
export type Trace = ReturnType<typeof readTrace>

/** 842 ms, 1.24 s */
export const timeOf = (ms: number) => ms < 1000 ? `${Math.round(ms)} ms` : `${+(ms / 1000).toFixed(2)} s`

/* ---- Layout, in pixels ---- */

type Point = [x: number, y: number]
const STEPS = [1, 2, 2.5, 5, 10]

/** Curve from one service to the next, with its length sampled once for the packet */
function curveOf([x1, y1]: Point, [x2, y2]: Point) {
  const dx = x2 - x1
  const at = (p: number): Point => {
    const q = 1 - p
    const a = 3 * q * q * p
    const b = 3 * q * p * p
    return [q ** 3 * x1 + a * (x1 + dx * 0.6) + b * (x1 + dx * 0.4) + p ** 3 * x2, (q ** 3 + a) * y1 + (b + p ** 3) * y2]
  }
  const points = Array.from({ length: 33 }, (_, i) => at(i / 32))
  let length = 0
  const lengths = points.map((p, i) => (length += i ? Math.hypot(p[0] - points[i - 1]![0], p[1] - points[i - 1]![1]) : 0))
  return { d: `M${x1} ${y1}C${x1 + dx * 0.6} ${y1} ${x1 + dx * 0.4} ${y2} ${x2} ${y2}`, points, lengths, length }
}
export type Curve = ReturnType<typeof curveOf>

export function pointOn({ points, lengths, length }: Curve, share: number): Point {
  const goal = share * length
  const i = Math.max(1, lengths.findIndex(l => l >= goal))
  const [a, b] = [points[i - 1]!, points[i]!]
  const p = clamp((goal - lengths[i - 1]!) / (lengths[i]! - lengths[i - 1]! || 1))
  return [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p]
}

/** Estimated width of a 12px label */
export const widthOf = (text: string) => text.length * 6.8

export function layoutOf(trace: Trace, width: number, map: boolean, chips: (string | undefined)[]) {
  const { rows, nodes, edges, lanes, columns, total } = trace
  const wide = width >= 640
  const top = 34
  const height = wide ? 30 : 44
  const indent = wide ? 14 : 12
  const list = top + rows.length * height + (wide ? 16 : 8)
  const gap = wide ? 56 : 52
  // Names of neighbours under the marks need some 62px each
  const mapWidth = !map ? 0 : wide ? Math.max(Math.min(Math.max(width * 0.34, 240), 330), 60 + (columns - 1) * 62) : width
  const pad = wide ? Math.min(38, Math.max(30, (mapWidth - (columns - 1) * 62) / 2)) : 42
  const mapHeight = wide ? (lanes - 1) * 48 + 92 : (lanes - 1) * gap + 84
  const full = !map ? list : wide ? Math.max(list, mapHeight) : list + mapHeight
  const end = wide ? Math.round(width - mapWidth) : width

  const nameWidth = wide ? Math.max(140, Math.min(200, end * 0.3)) : width - 104
  const left = wide ? Math.round(20 + nameWidth + 8) : 16
  let size = wide ? end - left - 78 : width - 32
  if (wide) rows.forEach((r, i) => chips[i] && (size = Math.min(size, (end - left - widthOf(chips[i]!) - 44) / r.b)))
  size = Math.max(60, size)

  const bars = rows.map((r, i) => {
    const y = top + i * height
    const x = left + r.a * size
    const w = Math.max(3, (r.b - r.a) * size)
    const mid = y + (wide ? 15 : 13)
    const fits = !wide || x + w + 6 + widthOf(chips[i] ?? '') + 24 <= end - 4
    const branch = 23 + (r.depth - 1) * indent
    return {
      x,
      w,
      y: y + (wide ? 10 : 26),
      mid,
      row: y,
      name: (wide ? 20 : 14) + r.depth * indent,
      nameWidth: nameWidth - r.depth * indent,
      /** A chip that has no room beside its bar lies on it */
      chip: !wide ? { right: width - end + 14 } : fits ? { left: x + w + 6 } : { middle: x + w / 2 },
      text: wide ? { left: x + w + 8 } : { right: 14 },
      branch: wide && r.above >= 0 ? `M${branch} ${top + r.above * height + 21}V${mid - 4}Q${branch} ${mid} ${branch + 4} ${mid}H${branch + 8}` : undefined,
    }
  })

  const ticks: { x: number, text: string, anchor: string }[] = []
  const rough = total * (wide ? 58 : 44) / size
  const unit = 10 ** Math.floor(Math.log10(rough))
  const step = unit * STEPS.find(s => s * unit >= rough)!
  for (let v = 0; rows.length && v < total * 0.999; v += step) {
    const text = !v ? '0' : total < 1000 ? `${+v.toFixed(2)}${wide ? ' ms' : ''}` : `${+(v / 1000).toFixed(2)}${wide ? ' s' : ''}`
    const x = left + v / total * size
    ticks.push({ x, text, anchor: !v ? 'start' : x + widthOf(text) / 2 > end - 8 ? 'end' : 'middle' })
  }

  const mapTop = wide ? 0 : list
  const spread = wide ? Math.min(gap, lanes > 1 ? (full - 92) / (lanes - 1) : gap) : gap
  const from = wide ? (full - (lanes - 1) * spread - 16) / 2 : mapTop + 34
  const mapLeft = (wide ? end : 0) + pad + (wide ? 0.5 : 0)
  const across = columns > 1 ? (mapWidth - pad * 2) / (columns - 1) : 0
  const spots = nodes.map(n => ({ x: columns > 1 ? mapLeft + n.column * across : mapLeft - pad + mapWidth / 2, y: from + n.lane * spread }))
  const r = wide ? 13 : 12
  const curves = edges.map((e) => {
    const [a, b] = [spots[e.from]!, spots[e.to]!]
    const way = b.x < a.x ? -1 : 1
    return a.x === b.x
      ? curveOf([a.x, a.y + Math.sign(b.y - a.y) * (r + 4)], [b.x, b.y - Math.sign(b.y - a.y) * (r + 4)])
      : curveOf([a.x + way * (r + 4), a.y], [b.x - way * (r + 4), b.y])
  })
  return { wide, width, height: full, list, end, rowHeight: height, left, size, bars, ticks, spots, curves, r, divider: !map ? undefined : wide ? `M${end + 0.5} 0V${full}` : `M0 ${list + 0.5}H${width}` }
}
