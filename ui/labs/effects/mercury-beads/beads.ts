import { between, boxDistance, clamp, lerp, smooth, TAU, type Random } from './math'
import { MOST } from './metal'

export interface Plate { hw: number, hh: number, r: number, edge: number }
/** Free room round the control, in px from its middle */
export interface Room { l: number, t: number, r: number, b: number }

export interface Throw {
  /** Beads on a control of ordinary size */
  count: number
  /** How far past the edge they roll, in px */
  near: number
  far: number
  /** Seconds until they are called back, and until the skin has closed */
  back: number
  close: number
}

interface Bead {
  x: number
  y: number
  vx: number
  vy: number
  /** Where it settles in the skin */
  hx: number
  hy: number
  /** Metal in it, in px³; its size follows from this */
  mass: number
  r: number
  /** Spread out in the skin (1) or a free bead (0) */
  flat: number
  /** Radius it covers once spread out, and where that is going */
  cover: number
  reach: number
  /** Seconds before it breaks loose, or sets off when gathering */
  wait: number
  /** Where it rolls to */
  dx: number
  dy: number
  far: number
  /** Oval wobble after it pinches off or merges */
  beat: number
  since: number
  ax: number
  ay: number
  /** Bead that swallows it */
  into: Bead | undefined
  small: boolean
  landed: boolean
}

/** Thickness of the skin in px; all of it goes into the beads */
const SKIN = 3.6
/** Rolling friction per second */
const DRAG = 7.5
/** Seconds in which the metal adapts to a control of another size */
const WEAR = 0.45

const massOf = (r: number, edge: number) => r < edge ? 2.0944 * r ** 3 : 2.0944 * edge ** 3 + Math.PI * (r * r - edge * edge) * edge * 0.8
function radiusOf(mass: number, edge: number) {
  const most = 2.0944 * edge ** 3
  return mass < most ? Math.cbrt(mass / 2.0944) : Math.sqrt((mass - most) / (Math.PI * edge * 0.8) + edge * edge)
}

/** Which way is out of the control */
function slopeOf(x: number, y: number, { hw, hh, r }: Plate): [number, number] {
  const e = 1.5
  return [
    (boxDistance(x + e, y, hw, hh, r) - boxDistance(x - e, y, hw, hh, r)) / (2 * e),
    (boxDistance(x, y + e, hw, hh, r) - boxDistance(x, y - e, hw, hh, r)) / (2 * e),
  ]
}

/** The metal of one control while it is not one closed skin */
export class Beads {
  readonly beads = new Float32Array(MOST * 4)
  readonly forms = new Float32Array(MOST * 4)
  readonly list: Bead[] = []
  /** Seconds since it broke */
  time = 0
  /** Share of the metal that lies in the skin */
  closed = 1
  private calm: Throw = { count: 0, near: 0, far: 0, back: 0, close: 0 }
  private gathering = false
  /** Share of the metal that the control needs, after it has changed size */
  private need = 1

  get busy() {
    return this.list.length > 0
  }

  clear() {
    this.list.length = 0
  }

  /** The control has another place or size: loose beads stay where they are on the page, and settle in the new one */
  shift(dx: number, dy: number, kx: number, ky: number) {
    for (const b of this.list) {
      b.x += dx
      b.y += dy
      b.hx *= kx
      b.hy *= ky
    }
    // A little more than its share, so it still runs in as drops
    this.need *= (kx * ky) ** 0.75
  }

  private inside(p: Plate, x: number, y: number, room: number) {
    return boxDistance(x, y, p.hw, p.hh, p.r) < -room
  }

  /** Cuts the skin into places of about the same size, each with its own share of the metal */
  private cut(p: Plate, kind: Throw, rnd: Random) {
    const area = 4 * p.hw * p.hh - (4 - Math.PI) * p.r * p.r
    const n = Math.round(clamp(kind.count * (area / 8000) ** 0.55, 8, MOST * 0.7))
    const places: { x: number, y: number, m: number }[] = []
    for (let i = 0; i < n; i++) {
      let best = { x: 0, y: 0, m: 1 }
      let most = -1
      for (let tries = 0; tries < 14; tries++) {
        const x = between(rnd, -p.hw, p.hw)
        const y = between(rnd, -p.hh, p.hh)
        if (!this.inside(p, x, y, Math.min(p.hw, p.hh) * 0.22)) continue
        const d = Math.min(1e6, ...places.map(o => (o.x - x) ** 2 + (o.y - y) ** 2))
        if (d > most) [best, most] = [{ x, y, m: 1 }, d]
      }
      places.push(best)
    }
    // A few heavy ones, more middling ones
    for (const o of places) o.m = 0.13 + 2.8 * rnd() ** 3
    const total = places.reduce((sum, o) => sum + o.m, 0)
    for (const o of places) o.m *= area * SKIN / total
    return places
  }

  private add(over: Partial<Bead>, edge: number) {
    if (this.list.length >= MOST) return
    const b: Bead = {
      x: 0, y: 0, vx: 0, vy: 0, hx: 0, hy: 0, mass: 1, r: 1, flat: 0, cover: 0, reach: 0, wait: 0, dx: 0, dy: 0, far: 0,
      beat: 0, since: 9, ax: 1, ay: 0, into: undefined, small: false, landed: false, ...over,
    }
    b.r = radiusOf(b.mass, edge)
    this.list.push(b)
  }

  /** Gives each bead a place where it fits, and the radius it needs there so that together they close the skin */
  private measure(p: Plate, fit = true) {
    const main = this.list.filter(b => !b.small && !b.into)
    if (fit) {
      for (const b of main) {
        const room = Math.min(b.r + 1, Math.min(p.hw, p.hh) * 0.92)
        const r = Math.max(1, p.r - room)
        const w = p.hw - room
        const h = p.hh - room
        const [nx, ny] = slopeOf(b.hx, b.hy, p)
        const over = boxDistance(b.hx, b.hy, w, h, Math.min(r, w, h))
        if (over > 0) {
          b.hx = clamp(b.hx - nx * over, -w, w)
          b.hy = clamp(b.hy - ny * over, -h, h)
        }
      }
    }
    for (const b of main) b.reach = b.r * 0.6
    const step = Math.max(3, Math.sqrt(p.hw * p.hh) / 14)
    for (let y = -p.hh; y <= p.hh; y += step) {
      for (let x = -p.hw; x <= p.hw; x += step) {
        if (!this.inside(p, x, y, -2)) continue
        let near: Bead | undefined
        let least = Infinity
        for (const b of main) {
          const d = (b.hx - x) ** 2 + (b.hy - y) ** 2
          if (d < least) [near, least] = [b, d]
        }
        if (near) near.reach = Math.max(near.reach, Math.sqrt(least) + step * 0.8 + 5)
      }
    }
  }

  /** Where a bead thrown from its place comes to rest: past the nearest edge, away from the press */
  private aim(b: Bead, p: Plate, kind: Throw, from: { x: number, y: number }, room: Room, rnd: Random) {
    let x = b.x - from.x
    let y = b.y - from.y
    const l = Math.hypot(x, y) || 1
    x /= l
    y /= l
    const [nx, ny] = slopeOf(b.x, b.y, p)
    x += nx + between(rnd, -0.65, 0.65)
    y += ny + between(rnd, -0.65, 0.65)
    const long = Math.hypot(x, y) || 1
    b.dx = x / long
    b.dy = y / long
    let out = 0
    while (out < 400 && boxDistance(b.x + b.dx * out, b.y + b.dy * out, p.hw, p.hh, p.r) < 0) out += 3
    // Heavy beads stay closer
    const past = lerp(kind.near, kind.far, rnd() ** 1.5) * clamp(1.25 - b.r / (p.edge * 2.2), 0.5, 1.2)
    const stay = b.r + 1.5
    const tx = clamp(b.x + b.dx * (out + past), Math.min(0, room.l + stay), Math.max(0, room.r - stay))
    const ty = clamp(b.y + b.dy * (out + past), Math.min(0, room.t + stay), Math.max(0, room.b - stay))
    b.far = Math.hypot(tx - b.x, ty - b.y)
    if (b.far > 0.5) {
      b.dx = (tx - b.x) / b.far
      b.dy = (ty - b.y) / b.far
    }
  }

  /** Breaks the skin from a point; metal that is loose already gets another knock */
  burst(p: Plate, kind: Throw, from: { x: number, y: number }, room: Room, rnd: Random) {
    const loose = this.busy
    this.calm = kind
    this.time = 0
    this.need = 1
    this.gathering = false
    if (!loose) {
      for (const { x, y, m } of this.cut(p, kind, rnd)) this.add({ x, y, hx: x, hy: y, mass: m, flat: 1 }, p.edge)
      const main = this.list.length
      this.measure(p, false)
      // Necks that snap leave a few droplets behind
      for (let i = 0; i < main * 0.55; i++) {
        const a = this.list[Math.floor(rnd() * main)]!
        const b = this.list[Math.floor(rnd() * main)]!
        if (a === b || Math.hypot(a.x - b.x, a.y - b.y) > p.edge * 3.2) continue
        const mass = 2.0944 * between(rnd, 1.7, 3.4) ** 3
        this.add({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, hx: a.x, hy: a.y, mass, flat: 1, small: true }, p.edge)
      }
      for (const b of this.list) b.cover = b.reach
    }
    for (const b of this.list) {
      b.landed = false
      b.wait = Math.hypot(b.x - from.x, b.y - from.y) / 1150 + rnd() * 0.02
      this.aim(b, p, kind, from, room, rnd)
    }
  }

  /** Loose beads all round that come in and form the control */
  gather(p: Plate, kind: Throw, room: Room, rnd: Random) {
    this.clear()
    this.calm = { ...kind, back: 0, close: 1.05 }
    this.time = 0
    this.need = 1
    this.gathering = true
    for (const { x, y, m } of this.cut(p, kind, rnd)) {
      const b: Partial<Bead> = { x, y, hx: x, hy: y, mass: m }
      this.add(b, p.edge)
      const made = this.list.at(-1)!
      this.aim(made, p, { ...kind, near: kind.near + 8, far: kind.far * 1.35 }, { x: 0, y: 0 }, room, rnd)
      made.x += made.dx * made.far
      made.y += made.dy * made.far
      made.wait = 0.08 + 0.26 * rnd()
    }
    this.measure(p)
    for (const b of this.list) b.cover = b.reach
  }

  /** Moves on; `land` hears of every bead that runs into the skin. True once the skin has closed. */
  step(dt: number, p: Plate, land: (b: { x: number, y: number, r: number }) => void) {
    if (!this.busy) return false
    const { list, calm, gathering } = this
    this.time += dt
    const t = this.time
    if (!gathering && t > calm.back && t - dt <= calm.back) this.measure(p)
    const last = t > calm.close - 0.28
    // What a smaller control has no room for wears off on the way in
    if (this.need !== 1 && t > calm.back && t < calm.back + WEAR) {
      const keep = this.need ** (dt / WEAR)
      for (const b of list) {
        b.mass *= keep
        b.r = radiusOf(b.mass, p.edge)
      }
    }
    const parts = Math.max(1, Math.ceil(dt / 0.006))
    const s = dt / parts
    for (let n = 0; n < parts; n++) {
      for (const b of list) {
        b.since += s
        b.beat *= Math.exp(-s * 8)
        if (b.wait > 0) {
          b.wait -= s
          if (b.wait <= 0 && !gathering) {
            b.vx += b.dx * b.far * DRAG
            b.vy += b.dy * b.far * DRAG
            b.beat = 0.13
            b.since = 0
            b.ax = b.dx
            b.ay = b.dy
          }
          continue
        }
        const home = gathering ? smooth(-0.05, 0.45, t - 0.1) : smooth(calm.back, calm.back + 0.3, t)
        if (home > 0) {
          // Pulled in harder and harder, without shooting past
          const w = lerp(0, last ? 24 : 12.5, home)
          b.vx += ((b.hx - b.x) * w * w - b.vx * 2 * w) * s
          b.vy += ((b.hy - b.y) * w * w - b.vy * 2 * w) * s
        }
        const slow = Math.exp(-s * DRAG * (1 - home))
        b.vx *= slow
        b.vy *= slow
        b.x += b.vx * s
        b.y += b.vy * s
        const off = Math.hypot(b.hx - b.x, b.hy - b.y)
        if (home > 0.3 && !b.into && (off < b.r * 0.3 + 1.5 || b.landed || last)) {
          if (!b.landed) {
            b.landed = true
            land(b)
          }
          b.flat = Math.min(1, b.flat + s / 0.27)
        }
        else if (!b.landed) b.flat = Math.max(0, b.flat - s / 0.13)
        b.cover += (b.reach - b.cover) * (1 - Math.exp(-s * 22))
      }
      if (gathering || t > calm.back) this.meet(s, p)
    }
    if (list.some(b => b.flat < 1 && !b.small && !b.into) || t < calm.back) return false
    this.clear()
    return true
  }

  /** Beads that touch pull each other in and become one, with the metal of both */
  private meet(s: number, p: Plate) {
    const { list } = this
    let joined = false
    for (let i = 0; i < list.length; i++) {
      const a = list[i]!
      if (a.into || a.flat > 0.05 || a.wait > 0) continue
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]!
        if (b.into || b.flat > 0.05 || b.wait > 0) continue
        const x = b.x - a.x
        const y = b.y - a.y
        const d = Math.hypot(x, y) || 1
        const gap = d - a.r - b.r
        if (gap > 5) continue
        if (gap < 1.5) {
          const [big, less] = a.mass > b.mass ? [a, b] : [b, a]
          less.into = big
          const share = less.mass / (big.mass + less.mass)
          big.hx = lerp(big.hx, less.hx, less.small ? 0 : share)
          big.hy = lerp(big.hy, less.hy, less.small ? 0 : share)
          big.beat = 0.16 * Math.sqrt(share * 2)
          big.since = 0
          big.ax = x / d
          big.ay = y / d
          joined = true
          if (less === a) break
          continue
        }
        const pull = 2600 * (1 - gap / 5) * s / (a.mass + b.mass)
        a.vx += x / d * pull * b.mass
        a.vy += y / d * pull * b.mass
        b.vx -= x / d * pull * a.mass
        b.vy -= y / d * pull * a.mass
      }
    }
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i]!
      let big = b.into
      if (!big) continue
      while (big.into) big = big.into
      b.into = big
      const flow = Math.min(b.mass, (b.mass * 16 + 900) * s)
      const share = flow / (big.mass + flow)
      big.x += (b.x - big.x) * share
      big.y += (b.y - big.y) * share
      big.mass += flow
      b.mass -= flow
      const pull = 1 - Math.exp(-s * 20)
      b.x += (big.x - b.x) * pull
      b.y += (big.y - b.y) * pull
      b.vx = big.vx
      b.vy = big.vy
      big.r = radiusOf(big.mass, p.edge)
      b.r = radiusOf(b.mass, p.edge)
      if (b.mass < 6) {
        big.mass += b.mass
        list.splice(i, 1)
      }
    }
    if (joined) this.measure(p)
  }

  /** Fills the arrays for the shader; returns how many beads there are */
  show(p: Plate) {
    const { list, beads, forms, gathering, time } = this
    let shut = 0
    list.forEach((b, i) => {
      const flat = b.flat * b.flat * (3 - 2 * b.flat)
      const born = gathering ? smooth(0, 0.2, time) : 1
      const pace = Math.hypot(b.vx, b.vy)
      // Small drops ring faster than heavy ones
      const ring = b.beat * Math.cos(b.since * TAU * clamp(70 / Math.max(b.r, 2), 5, 14))
      const run = Math.min(0.14, pace / 2600)
      const fast = run > Math.abs(ring)
      const r = lerp(b.r * born, b.small ? b.r : b.cover, flat)
      const out = Math.max(0, boxDistance(b.x, b.y, p.hw, p.hh, p.r) + b.r + 8)
      beads[i * 4] = b.x
      beads[i * 4 + 1] = b.y
      beads[i * 4 + 2] = r
      beads[i * 4 + 3] = 1 + (fast ? run : ring) * (1 - flat)
      forms[i * 4] = fast ? b.vx / pace : b.ax
      forms[i * 4 + 1] = fast ? b.vy / pace : b.ay
      forms[i * 4 + 2] = flat
      forms[i * 4 + 3] = out * (1 - flat)
      shut += b.small ? 0 : flat * b.cover * b.cover
    })
    const all = list.reduce((sum, b) => sum + (b.small ? 0 : b.cover * b.cover), 0)
    this.closed = all ? shut / all : 1
    return list.length
  }
}
