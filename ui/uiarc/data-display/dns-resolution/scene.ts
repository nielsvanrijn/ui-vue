export type DnsNode = 'browser' | 'resolver' | 'root' | 'tld' | 'authoritative'

export interface DnsNodeOptions {
  label?: string
  /** Quiet line under the name; of the nameserver also the host the TLD server refers to */
  meta?: string
  /** Shown on hover */
  detail?: string
  /** Iconify name, Simple Icons path data or an image URL */
  icon?: string
  /** Colour of the mark */
  color?: string
}

export type Tone = 'neutral' | 'accent' | 'success'
type Point = [x: number, y: number]

export const NODES: DnsNode[] = ['browser', 'resolver', 'root', 'tld', 'authoritative']

/* Layout, in units of the drawing */

interface Block {
  /** Centre of the top face */
  at: Point
  /** Half the width of the top face; its height is half of that */
  half: number
  depth: number
  /** The cache on top of the resolver */
  tier?: { half: number, depth: number }
}
export interface Layout {
  width: number
  height: number
  blocks: Record<DnsNode, Block>
  /** Control points of the arcs from the resolver, by the node at the other end */
  bends: Record<Exclude<DnsNode, 'resolver'>, Point>
}

export const WIDE: Layout = {
  width: 1000,
  height: 612,
  blocks: {
    browser: { at: [160, 290], half: 74, depth: 14 },
    resolver: { at: [480, 290], half: 84, depth: 20, tier: { half: 49, depth: 12 } },
    root: { at: [850, 80], half: 58, depth: 26 },
    tld: { at: [850, 272], half: 58, depth: 26 },
    authoritative: { at: [850, 464], half: 58, depth: 26 },
  },
  bends: { browser: [320, 166], root: [625.4, 86.8], tld: [665.3, 171], authoritative: [689, 310.8] },
}
export const TALL: Layout = {
  width: 390,
  height: 676,
  blocks: {
    browser: { at: [104, 122], half: 62, depth: 12 },
    resolver: { at: [112, 452], half: 70, depth: 18, tier: { half: 41, depth: 12 } },
    root: { at: [294, 104], half: 50, depth: 22 },
    tld: { at: [294, 318], half: 50, depth: 22 },
    authoritative: { at: [294, 532], half: 50, depth: 22 },
  },
  bends: { browser: [44, 251], root: [163.3, 201.4], tld: [192.9, 303], authoritative: [222.6, 446] },
}

const r = (v: number) => Math.round(v * 100) / 100

/** A point on a top face: `u` runs down to the right, `v` down to the left, both from -0.5 to 0.5 */
export const onTop = ([x, y]: Point, half: number, u: number, v: number): Point => [r(x + (u - v) * half), r(y + (u + v) * half / 2)]

export function faces([x, y]: Point, half: number, depth: number) {
  const h = half / 2
  return {
    top: `M${x} ${y - h}L${x + half} ${y}L${x} ${y + h}L${x - half} ${y}Z`,
    left: `M${x - half} ${y}L${x} ${y + h}V${y + h + depth}L${x - half} ${y + depth}Z`,
    right: `M${x + half} ${y}L${x} ${y + h}V${y + h + depth}L${x + half} ${y + depth}Z`,
  }
}

/** Where the arcs meet a node: the middle of its upper face */
export const portOf = ({ at: [x, y], tier }: Block): Point => [x, y - (tier?.depth ?? 0)]
const floorOf = ({ at: [x, y], depth }: Block): Point => [x, y + depth + 6]

export interface Route { d: string, floor: [Point, Point], curve: [Point, Point, Point], lengths: number[] }

const SAMPLES = 64
const along = ([a, b, c]: Route['curve'], u: number): Point => {
  const k = 1 - u
  return [k * k * a[0] + 2 * k * u * b[0] + u * u * c[0], k * k * a[1] + 2 * k * u * b[1] + u * u * c[1]]
}

/** The arc between the resolver and a node. The browser's runs to the resolver, the others away from it */
export function routeOf(layout: Layout, node: Exclude<DnsNode, 'resolver'>): Route {
  const ends = node === 'browser' ? [layout.blocks.browser, layout.blocks.resolver] : [layout.blocks.resolver, layout.blocks[node]]
  const curve: Route['curve'] = [portOf(ends[0]!), layout.bends[node], portOf(ends[1]!)]
  const lengths = [0]
  let last = curve[0]
  for (let i = 1; i <= SAMPLES; i++) {
    const p = along(curve, i / SAMPLES)
    lengths.push(lengths[i - 1]! + Math.hypot(p[0] - last[0], p[1] - last[1]))
    last = p
  }
  return { d: `M${curve[0]}Q${curve[1]} ${curve[2]}`, floor: [floorOf(ends[0]!), floorOf(ends[1]!)], curve, lengths }
}

/** Curve parameter at a share of the length, so that travel is even */
function paramAt({ lengths }: Route, share: number) {
  const goal = Math.min(1, Math.max(0, share)) * lengths[SAMPLES]!
  let i = 1
  while (i < SAMPLES && lengths[i]! < goal) i++
  return (i - 1 + (goal - lengths[i - 1]!) / (lengths[i]! - lengths[i - 1]!)) / SAMPLES
}

export const pointAt = (route: Route, share: number) => along(route.curve, paramAt(route, share))

/** The part of an arc between two shares of its length */
export function partOf(route: Route, from: number, to: number) {
  const [a, b, c] = route.curve
  const [u, w] = [paramAt(route, from), paramAt(route, to)]
  const mix = (i: 0 | 1) => (1 - u) * (1 - w) * a[i] + ((1 - u) * w + u * (1 - w)) * b[i] + u * w * c[i]
  const [p, q] = [along(route.curve, u), along(route.curve, w)]
  return `M${r(p[0])} ${r(p[1])}Q${r(mix(0))} ${r(mix(1))} ${r(q[0])} ${r(q[1])}`
}

/* Timeline, in ms */

export const CYCLE = 16000
export const STEPS = [0, 2000, 4200, 6400, 8550, 11100]
/** A frame of each step in which everything has arrived */
export const SETTLED = [1950, 4140, 6340, 8540, 10900, 13500]
const EXPIRES = 15000

export type Packet = 'query' | 'referral' | 'answer'
interface Hop { route: Exclude<DnsNode, 'resolver'>, from: number, to: number, back: boolean, kind: Packet }

const HOPS: Hop[] = [
  { route: 'browser', from: 500, to: 1450, back: false, kind: 'query' },
  { route: 'root', from: 2050, to: 2950, back: false, kind: 'query' },
  { route: 'root', from: 3250, to: 4150, back: true, kind: 'referral' },
  { route: 'tld', from: 4250, to: 5150, back: false, kind: 'query' },
  { route: 'tld', from: 5450, to: 6350, back: true, kind: 'referral' },
  { route: 'authoritative', from: 6450, to: 7350, back: false, kind: 'query' },
  { route: 'authoritative', from: 7650, to: 8550, back: true, kind: 'answer' },
  { route: 'browser', from: 8800, to: 9750, back: true, kind: 'answer' },
  { route: 'browser', from: 11600, to: 12200, back: false, kind: 'query' },
  { route: 'browser', from: 12300, to: 12900, back: true, kind: 'answer' },
]

/** Sine ease from 0 to 1 between two moments */
export const ramp = (t: number, from: number, to: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, (t - from) / (to - from))))) / 2

/** Leaves and arrives per node: arrivals light up the whole edge, departures only the port */
const BEATS = HOPS.flatMap(({ route, from, to, back }) => {
  const [start, end]: DnsNode[] = (route === 'browser') !== back ? [route, 'resolver'] : ['resolver', route]
  // The arcs of the servers run away from the resolver
  return [{ node: start!, at: from, arrives: false }, { node: end!, at: to, arrives: true }]
})

export function glowAt(node: DnsNode, t: number) {
  let port = 0
  let edge = 0
  for (const b of BEATS) {
    const age = (t - b.at) / 800
    if (b.node !== node || age < 0 || age >= 1) continue
    const left = (1 - age) ** 2
    port = 1 - (1 - port) * (1 - left * (b.arrives ? 1 : 0.6))
    if (b.arrives) edge = Math.max(edge, left * 0.75)
  }
  return { port, edge }
}

export function packetAt(t: number) {
  const hop = HOPS.find(h => t >= h.from && t < h.to)
  if (!hop) return
  const p = (t - hop.from) / (hop.to - hop.from)
  const share = ramp(p, 0, 1)
  return { ...hop, share: hop.back ? 1 - share : share, opacity: Math.min(ramp(p, 0, 0.18), 1 - ramp(p, 0.82, 1)) }
}

/** 1 while the story runs, to 0 before it starts over */
export const stayAt = (t: number) => 1 - ramp(t, 15400, 15950)

/** How far a route is lit; the servers' step back once the cache answers */
export function litAt(node: DnsNode, t: number) {
  const hop = HOPS.find(h => h.route === node)
  if (!hop) return 0
  return ramp(t, hop.from, hop.to) * (node === 'browser' ? 1 : 1 - 0.65 * ramp(t, 11100, 11700)) * stayAt(t)
}

/** The light on a server while it looks something up */
export function lampAt(node: DnsNode, t: number) {
  const [ask, reply] = HOPS.filter(h => h.route === node)
  return ask && reply ? Math.min(ramp(t, ask.to, ask.to + 100), 1 - ramp(t, reply.from, reply.from + 350)) : 0
}

/** Share of the TTL ring that is drawn */
export const ringAt = (t: number) => t >= EXPIRES ? 0 : Math.min(Math.max(0, (t - 8550) / 260), (EXPIRES - t) / (EXPIRES - 9050))
export const secondsAt = (t: number, ttl: number) => Math.ceil(ttl * Math.min(1, Math.max(0, (EXPIRES - t) / (EXPIRES - 9050))))

/** How far line `i` of the page in the browser is drawn */
export const lineAt = (i: number, t: number) => t < 13000 ? ramp(t, 9925 + i * 137, 10295 + i * 137) : 1 - ramp(t, 15550, CYCLE)
export const onlineAt = (t: number) => ramp(t, 9750, 9950) * stayAt(t)

export const recordAt = (t: number) => Math.min(ramp(t, 8550, 8880), 1 - ramp(t, 15200, 15540))
export const recordRise = (t: number) => -6 * (1 - Math.min(1, Math.max(0, (t - 8550) / 330))) ** 2
export const recordHit = (t: number) => t >= 12200 && t < 13100

export const stepAt = (t: number) => STEPS.findLastIndex(s => t >= s)
export const captionAt = (t: number) => {
  const step = stepAt(t)
  const [from, to] = [STEPS[step]!, STEPS[step + 1] ?? CYCLE]
  return Math.min(ramp(t, from, from + 280), 1 - ramp(t, to - 160, to))
}
export const barAt = (step: number, t: number) => Math.min(1, Math.max(0, (t - STEPS[step]!) / ((STEPS[step + 1] ?? CYCLE) - STEPS[step]!)))

export interface Names { tld: string, host: string, address: string, lookupMs: number, cachedMs: number }

export function statusAt(node: DnsNode, t: number, n: Names): { text: string, tone: Tone, opacity: number } {
  const stay = stayAt(t)
  const is = (text: string, tone: Tone, opacity = ramp(t, 0, 330)) => ({ text, tone, opacity: Math.min(opacity, stay) })
  if (node === 'browser') {
    if (t < 500) return is('Ready', 'neutral')
    if (t < 9750) return is(`Resolving ${Math.round(n.lookupMs * (t - 500) / 9250)} ms`, 'accent')
    if (t < 10450) return is('Connecting', 'accent')
    if (t < 11600) return is(`Connected in ${n.lookupMs} ms`, 'success')
    if (t < 12900) return is('Resolving', 'accent')
    return is(`Connected in ${n.cachedMs} ms`, 'success')
  }
  if (node === 'resolver') {
    if (t < 1450) return is('Waiting', 'neutral')
    if (t < 1800) return is('Checking cache', 'accent')
    if (t < 2050) return is('Not cached', 'accent')
    if (t < 4250) return is('Asking root', 'accent')
    if (t < 6450) return is(`Asking ${n.tld}`, 'accent')
    if (t < 8550) return is(`Asking ${n.host}`, 'accent')
    if (t < 12200) return is('Answer cached', 'success')
    if (t < EXPIRES) return is('Cache hit', 'success')
    return is('Expired', 'neutral')
  }
  const [ask, reply] = HOPS.filter(h => h.route === node)
  const seen = ramp(t, ask!.to, ask!.to + 240)
  if (t < reply!.from) return is('Looking up', 'accent', seen)
  if (node === 'authoritative') return is(n.address, 'success', seen)
  return is(`Try ${node === 'root' ? n.tld : n.host}`, 'accent', seen)
}
