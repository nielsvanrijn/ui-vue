export interface Grid {
  cardW: number
  cardH: number
  /** Distance between neighbouring cards' corners */
  stepX: number
  stepY: number
  /** Height of the ports on a card's sides */
  portY: number
  /** Side of a flow's square */
  square: number
  /** Room between a boundary and its cards; the label sits in the largest one */
  boundPad: number
  boundTop: number
  boundBottom: number
  margin: number
  /** Columns are drawn as rows, so flows run from top to bottom */
  stacked: boolean
}

/** Natural size of the diagram; the component zooms it to the width. Side ports sit level with the name row */
export const WIDE: Grid = { cardW: 204, cardH: 84, stepX: 340, stepY: 136, portY: 42, square: 28, boundPad: 14, boundTop: 42, boundBottom: 14, margin: 16, stacked: false }

/** For narrow containers: `across` cards side by side in `width`, at full text size */
export function stackedGrid(width: number, across: number): Grid {
  const gap = 34
  const margin = 8
  const cardW = Math.min(150, Math.max(80, Math.floor((width - 2 * margin - (across - 1) * gap) / across)))
  return { cardW, cardH: 118, stepX: cardW + gap, stepY: 202, portY: 59, square: 24, boundPad: 6, boundTop: 6, boundBottom: 28, margin, stacked: true }
}

const CORNER = 12

export interface Rect { x: number, y: number, w: number, h: number }
export interface Pt { x: number, y: number }
export interface Route { d: string, length: number, from: Pt, to: Pt, mid: Pt }

export function cardRect(col: number, row: number, g: Grid): Rect {
  const [x, y] = g.stacked ? [row, col] : [col, row]
  return { x: x * g.stepX, y: y * g.stepY, w: g.cardW, h: g.cardH }
}

export function boundRect(cards: Rect[], g: Grid): Rect {
  const x0 = Math.min(...cards.map(c => c.x)) - g.boundPad
  const y0 = Math.min(...cards.map(c => c.y)) - g.boundTop
  const x1 = Math.max(...cards.map(c => c.x + c.w)) + g.boundPad
  const y1 = Math.max(...cards.map(c => c.y + c.h)) + g.boundBottom
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** Shift so every card has the grid's margin and every boundary 2px */
export function frame(cards: Rect[], bounds: Rect[], { margin }: Grid) {
  const xs = [...cards.map(c => c.x - margin), ...bounds.map(b => b.x - 2)]
  const ys = [...cards.map(c => c.y - margin), ...bounds.map(b => b.y - 2)]
  const xe = [...cards.map(c => c.x + c.w + margin), ...bounds.map(b => b.x + b.w + 2)]
  const ye = [...cards.map(c => c.y + c.h + margin), ...bounds.map(b => b.y + b.h + 2)]
  const ox = -Math.min(...xs)
  const oy = -Math.min(...ys)
  return { ox, oy, w: Math.max(...xe) + ox, h: Math.max(...ye) + oy }
}

/**
 * A soft connector from a to b: straight when they share a row or a column,
 * otherwise out of the side, a rounded bend in the gap between the columns and in.
 * Stacked, the bend sits in the gap between the rows instead.
 * Points run from a to b, so the light travels sender → receiver.
 */
export function route(a: Rect, b: Rect, g: Grid): Route {
  const sameCol = Math.abs(a.x - b.x) < 1
  if (sameCol) {
    const down = b.y > a.y
    const from = { x: a.x + a.w / 2, y: down ? a.y + a.h : a.y }
    const to = { x: b.x + b.w / 2, y: down ? b.y : b.y + b.h }
    return { d: `M${from.x} ${from.y}V${to.y}`, length: Math.abs(to.y - from.y), from, to, mid: { x: from.x, y: (from.y + to.y) / 2 } }
  }
  if (g.stacked && Math.abs(a.y - b.y) >= 1) return routeDown(a, b)
  const right = b.x > a.x
  const from = { x: right ? a.x + a.w : a.x, y: a.y + g.portY }
  const to = { x: right ? b.x : b.x + b.w, y: b.y + g.portY }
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

function routeDown(a: Rect, b: Rect): Route {
  const down = b.y > a.y
  const from = { x: a.x + a.w / 2, y: down ? a.y + a.h : a.y }
  const to = { x: b.x + b.w / 2, y: down ? b.y : b.y + b.h }
  const my = (from.y + to.y) / 2
  const dx = to.x - from.x
  const r = Math.min(CORNER, Math.abs(dx) / 2, Math.abs(my - from.y))
  const sx = dx > 0 ? 1 : -1
  const sy = down ? 1 : -1
  const d = `M${from.x} ${from.y}V${my - sy * r}Q${from.x} ${my} ${from.x + sx * r} ${my}`
    + `H${to.x - sx * r}Q${to.x} ${my} ${to.x} ${my + sy * r}V${to.y}`
  const length = Math.abs(my - from.y) * 2 - 2 * r + Math.abs(dx) - 2 * r + Math.PI * r
  return { d, length, from, to, mid: { x: (from.x + to.x) / 2, y: my } }
}
