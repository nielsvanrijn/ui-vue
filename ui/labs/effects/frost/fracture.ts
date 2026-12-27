import { clamp, rand, TAU, type Point } from './stage'

export interface Shard extends Point {
  /** The point the piece formed round; every point of it is nearer to this one than to any other */
  site: Point
  /** Corners as x, y pairs, clockwise */
  poly: number[]
  /** Distance from the centre to the nearest side */
  inner: number
}

/** Corner points of a rounded rect round 0,0 */
export function roundedPoly(w: number, h: number, r: number) {
  const poly: number[] = []
  const steps = r > 1 ? 5 : 0
  for (let c = 0; c < 4; c++) {
    const cx = (c === 1 || c === 0 ? 1 : -1) * (w / 2 - r)
    const cy = (c === 1 || c === 2 ? 1 : -1) * (h / 2 - r)
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI / 2 + (c + (steps ? i / steps : 0.5)) * Math.PI / 2
      const reach = steps ? r : r * Math.SQRT2
      poly.push(cx + Math.cos(a) * reach, cy + Math.sin(a) * reach)
    }
  }
  return poly
}

/** Keeps the part of `poly` nearer to `a` than to `b` */
function nearer(poly: number[], a: Point, b: Point) {
  const nx = b.x - a.x
  const ny = b.y - a.y
  const mid = (nx * (a.x + b.x) + ny * (a.y + b.y)) / 2
  const out: number[] = []
  for (let i = 0; i < poly.length; i += 2) {
    const j = (i + 2) % poly.length
    const px = poly[i]!
    const py = poly[i + 1]!
    const qx = poly[j]!
    const qy = poly[j + 1]!
    const p = px * nx + py * ny - mid
    const q = qx * nx + qy * ny - mid
    if (p <= 0) out.push(px, py)
    if (p <= 0 !== q <= 0) {
      const t = p / (p - q)
      out.push(px + (qx - px) * t, py + (qy - py) * t)
    }
  }
  return out
}

/** Breaks a convex sheet round the point of impact: small pieces close by, long ones further out */
export function fracture(sheet: number[], w: number, h: number, hit: Point, count: number): Shard[] {
  const sites: Point[] = []
  const reach = Math.hypot(w / 2 + Math.abs(hit.x), h / 2 + Math.abs(hit.y))
  const turn = rand(0, TAU)
  for (let i = 0; sites.length < count && i < count * 14; i++) {
    const at = ((i % (count * 2)) + 0.6) / (count * 2)
    const d = reach * at ** 1.15 * rand(0.85, 1.15)
    const a = turn + i * 2.39996 + rand(-0.3, 0.3)
    const x = hit.x + Math.cos(a) * d
    const y = hit.y + Math.sin(a) * d
    if (Math.abs(x) < w / 2 && Math.abs(y) < h / 2) sites.push({ x, y })
  }
  const shards: Shard[] = []
  for (const site of sites) {
    let poly = sheet
    for (const other of sites) if (other !== site && poly.length) poly = nearer(poly, site, other)
    if (poly.length < 6) continue
    let x = 0
    let y = 0
    for (let i = 0; i < poly.length; i += 2) {
      x += poly[i]! / (poly.length / 2)
      y += poly[i + 1]! / (poly.length / 2)
    }
    let inner = Infinity
    for (let i = 0; i < poly.length; i += 2) {
      const j = (i + 2) % poly.length
      const ex = poly[j]! - poly[i]!
      const ey = poly[j + 1]! - poly[i + 1]!
      const len = Math.hypot(ex, ey)
      if (len > 0.01) inner = Math.min(inner, Math.abs((x - poly[i]!) * ey - (y - poly[i + 1]!) * ex) / len)
    }
    shards.push({ x, y, site, poly, inner: Math.max(0.5, inner) })
  }
  return shards
}

export const shardCount = (w: number, h: number) => Math.round(clamp(9 + w * h / 1900, 10, 30))
