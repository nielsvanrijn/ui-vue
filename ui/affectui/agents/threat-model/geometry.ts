// Natural size of the diagram; the component zooms it to the width
export const CARD_W = 204
export const CARD_H = 84
export const COL = 340
export const ROW = 136
/** Ports on the sides sit level with the name row */
export const PORT_Y = 39
export const BOUND_PAD = 14
export const BOUND_TOP = 42
const MARGIN = 16
const CORNER = 12

export interface Rect { x: number, y: number, w: number, h: number }
export interface Pt { x: number, y: number }
export interface Route { d: string, length: number, from: Pt, to: Pt, mid: Pt }

export function cardRect(col: number, row: number): Rect {
  return { x: col * COL, y: row * ROW, w: CARD_W, h: CARD_H }
}

export function boundRect(cards: Rect[]): Rect {
  const x0 = Math.min(...cards.map(c => c.x)) - BOUND_PAD
  const y0 = Math.min(...cards.map(c => c.y)) - BOUND_TOP
  const x1 = Math.max(...cards.map(c => c.x + c.w)) + BOUND_PAD
  const y1 = Math.max(...cards.map(c => c.y + c.h)) + BOUND_PAD
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** Shift so every card has a 16px margin and every boundary 2px */
export function frame(cards: Rect[], bounds: Rect[]) {
  const xs = [...cards.map(c => c.x - MARGIN), ...bounds.map(b => b.x - 2)]
  const ys = [...cards.map(c => c.y - MARGIN), ...bounds.map(b => b.y - 2)]
  const xe = [...cards.map(c => c.x + c.w + MARGIN), ...bounds.map(b => b.x + b.w + 2)]
  const ye = [...cards.map(c => c.y + c.h + MARGIN), ...bounds.map(b => b.y + b.h + 2)]
  const ox = -Math.min(...xs)
  const oy = -Math.min(...ys)
  return { ox, oy, w: Math.max(...xe) + ox, h: Math.max(...ye) + oy }
}

/**
 * A soft connector from a to b: straight when they share a row or a column,
 * otherwise out of the side, a rounded bend in the gap between the columns and in.
 * Points run from a to b, so the light travels sender → receiver.
 */
export function route(a: Rect, b: Rect): Route {
  const sameCol = Math.abs(a.x - b.x) < 1
  if (sameCol) {
    const down = b.y > a.y
    const from = { x: a.x + a.w / 2, y: down ? a.y + a.h : a.y }
    const to = { x: b.x + b.w / 2, y: down ? b.y : b.y + b.h }
    return { d: `M${from.x} ${from.y}V${to.y}`, length: Math.abs(to.y - from.y), from, to, mid: { x: from.x, y: (from.y + to.y) / 2 } }
  }
  const right = b.x > a.x
  const from = { x: right ? a.x + a.w : a.x, y: a.y + PORT_Y }
  const to = { x: right ? b.x : b.x + b.w, y: b.y + PORT_Y }
  const mx = (from.x + to.x) / 2
  const dy = to.y - from.y
  if (Math.abs(dy) < 1) {
    return { d: `M${from.x} ${from.y}H${to.x}`, length: Math.abs(to.x - from.x), from, to, mid: { x: mx, y: from.y } }
  }
  const r = Math.min(CORNER, Math.abs(dy) / 2, Math.abs(mx - from.x))
  const sx = right ? 1 : -1
  const sy = dy > 0 ? 1 : -1
  const d = `M${from.x} ${from.y}H${mx - sx * r}Q${mx} ${from.y} ${mx} ${from.y + sy * r}`
    + `V${to.y - sy * r}Q${mx} ${to.y} ${mx + sx * r} ${to.y}H${to.x}`
  const length = Math.abs(mx - from.x) * 2 - 2 * r + Math.abs(dy) - 2 * r + Math.PI * r
  return { d, length, from, to, mid: { x: mx, y: (from.y + to.y) / 2 } }
}
