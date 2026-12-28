export interface Point { x: number, y: number }
/** An element as a slab of glass: its centre, size and corner radius */
export interface Glass extends Point { w: number, h: number, r: number }
export interface Aim {
  /** Where the light enters, with the outward normal */
  face: Face
  /** Direction outside and inside the glass */
  out: Point
  in: Point
  /** The point the light passes through */
  through: Point
}
export interface Face extends Point { normal: Point }
export interface Ray {
  from: Point
  dir: Point
  length: number
  /** Seconds after which the light gets here, and how long it takes to cross */
  start: number
  duration: number
  inside: boolean
  power: number
  /** A weak reflection beside the main path */
  ghost: boolean
}
export interface Contact extends Face {
  time: number
  power: number
  /** The point a pulse strikes, instead of a surface it crosses */
  strike: boolean
}
export interface Path { rays: Ray[], contacts: Contact[] }

const GLASS = 1.53
/** Steepest angle to the normal inside; its way out is still 66° from the normal */
const STEEP = 0.64
const ARRIVAL = 0.115

export function shift(p: Point, d: Point, length: number): Point {
  return { x: p.x + length * d.x, y: p.y + length * d.y }
}

const reverse = (d: Point) => ({ x: -d.x, y: -d.y })
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const reflect = (d: Point, n: Point) => shift(d, n, -2 * dot(d, n))

function turn(d: Point, angle: number): Point {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return { x: d.x * c - d.y * s, y: d.x * s + d.y * c }
}

/** Snell's law: the part of the direction along the surface scales with the ratio; null past the critical angle */
function bend(d: Point, n: Point, ratio: number) {
  const cos = dot(d, n)
  const k = 1 - ratio * ratio * (1 - cos * cos)
  if (k < 0) return null
  return shift({ x: d.x * ratio, y: d.y * ratio }, n, Math.sign(cos) * Math.sqrt(k) - ratio * cos)
}

const fresnel = (d: Point, n: Point) => 0.042 + 0.958 * (1 - Math.abs(dot(d, n))) ** 5

/** Where a ray from inside the rounded rectangle meets its outline */
function edge(g: Glass, p: Point, d: Point): Face {
  const sx = d.x < 0 ? -1 : 1
  const sy = d.y < 0 ? -1 : 1
  const tx = d.x ? (g.x + sx * g.w / 2 - p.x) / d.x : Infinity
  const ty = d.y ? (g.y + sy * g.h / 2 - p.y) / d.y : Infinity
  const at = shift(p, d, Math.max(0, Math.min(tx, ty)))
  const dx = g.w / 2 - g.r
  const dy = g.h / 2 - g.r
  if (!g.r || Math.abs(at.x - g.x) <= dx || Math.abs(at.y - g.y) <= dy)
    return { ...at, normal: tx < ty ? { x: sx, y: 0 } : { x: 0, y: sy } }
  const cx = g.x + Math.sign(at.x - g.x) * dx
  const cy = g.y + Math.sign(at.y - g.y) * dy
  const offset = (cx - p.x) * d.y - (cy - p.y) * d.x
  const along = Math.sqrt(Math.max(0, g.r * g.r - offset * offset))
  const x = along * d.x - offset * d.y
  const y = along * d.y + offset * d.x
  return { x: cx + x, y: cy + y, normal: { x: x / g.r, y: y / g.r } }
}

/** Length of a ray up to the sides of the picture */
function reach(p: Point, d: Point, size: Point) {
  return Math.max(0, Math.min(
    d.x ? ((d.x > 0 ? size.x : 0) - p.x) / d.x : Infinity,
    d.y ? ((d.y > 0 ? size.y : 0) - p.y) / d.y : Infinity,
  ))
}

/** Finds the way in that leads through `through` in direction `d`, turned towards the surface where glass can't bend light that far */
function enter(g: Glass, through: Point, d: Point): Aim {
  let face = edge(g, through, reverse(d))
  for (let i = 0; i < 12; i++) {
    const inward = reverse(face.normal)
    const angle = Math.atan2(cross(inward, d), dot(inward, d))
    if (Math.abs(angle) <= STEEP + 0.001) break
    d = turn(inward, Math.sign(angle) * STEEP)
    face = edge(g, through, reverse(d))
  }
  const back = bend(reverse(d), face.normal, GLASS)
  return { face, in: d, out: back ? reverse(back) : d, through }
}

/**
 * Aims at a point of the element. The light comes from the side of that point and runs through it to the centre.
 * With an `angle` (radians), and close to the centre, it travels in that direction instead.
 */
export function aim(g: Glass, at: Point | undefined, angle: number | undefined, fallback: number): Aim {
  const off = at ? { x: at.x - g.x, y: at.y - g.y } : { x: 0, y: 0 }
  const outside = Math.abs(off.x) > g.w / 2 || Math.abs(off.y) > g.h / 2
  const centred = Math.hypot(off.x / g.w, off.y / g.h) < 0.07
  const far = Math.hypot(off.x, off.y)
  let through: Point = { x: g.x, y: g.y }
  if (at && !outside && far > 0.01) {
    // Keep the point off the very edge and inside a rounded corner
    const d = { x: off.x / far, y: off.y / far }
    through = shift(g, d, Math.min(far, Math.max(0, apart(g, edge(g, g, d)) - 1.5)))
  }
  if (angle === undefined && !centred && !outside) return enter(g, through, { x: -off.x / far, y: -off.y / far })

  // The direction outside is given: find the bent one that passes through the point
  const way = angle ?? (outside ? Math.atan2(-off.y, -off.x) : fallback)
  const out = { x: Math.cos(way), y: Math.sin(way) }
  let d = out
  for (let i = 0; i < 6; i++) d = bend(out, edge(g, through, reverse(d)).normal, 1 / GLASS) ?? out
  return enter(g, through, d)
}

/** Follows the light through the glass until it has left or faded */
export function trace(g: Glass, size: Point, a: Aim, hit: boolean): Path {
  const rays: Ray[] = []
  const contacts: Contact[] = []
  const { face, out } = a

  function outside(from: Point, dir: Point, start: number, power: number, ghost: boolean) {
    rays.push({ from, dir, length: reach(from, dir, size), start, duration: 0.15, power, inside: false, ghost })
  }

  const incident = reach(face, reverse(out), size)
  contacts.push({ ...face, time: ARRIVAL, power: hit ? 0.62 : 1, strike: false })
  rays.push({ from: shift(face, out, -incident), dir: out, length: incident, start: 0, duration: ARRIVAL, inside: false, power: 1, ghost: false })
  outside(face, reflect(out, face.normal), ARRIVAL, Math.sqrt(fresnel(out, face.normal)) * 0.72, true)

  let dir = a.in
  let from: Point = face
  let time = ARRIVAL
  let power = 1 - fresnel(out, face.normal)
  let ghost = false
  const inner = (length: number, strength: number) => {
    const duration = Math.min(0.18, length / 1250)
    rays.push({ from, dir, length, start: time, duration, inside: true, power: strength, ghost })
    time += duration
  }
  if (hit) {
    inner(apart(from, a.through), power)
    from = a.through
    contacts.push({ ...from, normal: reverse(dir), time, power: 1, strike: true })
    // The strike takes most of the light; what is left runs on through the centre
    power *= 0.42
  }
  for (let i = 0; i < 9 && power > 0.008; i++) {
    const next = edge(g, from, dir)
    inner(apart(from, next), ghost ? Math.sqrt(power) * 0.6 : power)
    const exit = bend(dir, next.normal, GLASS)
    if (!ghost) contacts.push({ ...next, time, power: power * (exit ? 0.74 : 0.54), strike: false })
    if (exit) {
      const r = fresnel(dir, next.normal)
      outside(next, exit, time, (ghost ? Math.sqrt(power) * 0.52 : power) * (1 - r), ghost)
      if (ghost) break
      ghost = true
      power *= r
    }
    dir = reflect(dir, next.normal)
    from = next
    power *= 0.93
  }
  return { rays, contacts }
}
