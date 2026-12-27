export interface SignaturePoint { x: number, y: number, w: number }
export type SignatureStroke = SignaturePoint[]

/** The pad's own coordinate space, so a signature survives a resize */
export const PAD = { w: 440, h: 176 }

const f = (n: number) => n.toFixed(1)

/** One curve per input point, from midpoint to midpoint, each with its own width */
export function segments(stroke: SignatureStroke) {
  const [first] = stroke
  if (!first) return []
  if (stroke.length === 1) return [{ d: `M${f(first.x)} ${f(first.y)}h.01`, w: f(first.w * 1.5) }]
  return stroke.slice(1).map((p, i) => {
    const prev = stroke[i]!
    const before = stroke[i - 1]
    const from = before ? { x: (before.x + prev.x) / 2, y: (before.y + prev.y) / 2 } : prev
    const last = i === stroke.length - 2
    const to = last ? p : { x: (prev.x + p.x) / 2, y: (prev.y + p.y) / 2 }
    return { d: `M${f(from.x)} ${f(from.y)}Q${f(prev.x)} ${f(prev.y)} ${f(to.x)} ${f(to.y)}`, w: f((prev.w + p.w) / 2) }
  })
}

/** Adds a pointer position: steadied a little, and thinner the faster the pen moves */
export function extend(stroke: SignatureStroke, x: number, y: number, elapsed: number, pressure?: number) {
  const last = stroke.at(-1)
  if (!last) {
    stroke.push({ x, y, w: 2.4 })
    return
  }
  const nx = last.x + (x - last.x) * 0.6
  const ny = last.y + (y - last.y) * 0.6
  const moved = Math.hypot(nx - last.x, ny - last.y)
  if (moved < 0.8) return
  const speed = moved / Math.max(1, elapsed)
  const goal = pressure === undefined ? 1.2 + 2.9 / (1 + speed * 1.9) : 0.9 + pressure * 4
  stroke.push({ x: nx, y: ny, w: last.w + (goal - last.w) * 0.22 })
}

export function bounds(strokes: SignatureStroke[]) {
  const all = strokes.flat()
  const pad = 6
  const x = Math.min(...all.map(p => p.x)) - pad
  const y = Math.min(...all.map(p => p.y)) - pad
  return { x, y, w: Math.max(...all.map(p => p.x)) + pad - x, h: Math.max(...all.map(p => p.y)) + pad - y }
}

export function toSvg(strokes: SignatureStroke[]) {
  const b = bounds(strokes)
  const paths = strokes.flatMap(segments).map(s => `<path d="${s.d}" stroke-width="${s.w}"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(b.x)} ${f(b.y)} ${f(b.w)} ${f(b.h)}" fill="none" stroke="currentColor" stroke-linecap="round">${paths}</svg>`
}
