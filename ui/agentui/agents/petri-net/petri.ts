export interface PetriPlace {
  id: string
  label: string
  /** Grid column – places and transitions alternate by column; halves are fine */
  col: number
  /** Grid row – rows keep parallel work apart; halves are fine */
  row: number
  /** Tokens it starts with */
  tokens?: number
  /** "end" draws the final place with a check once a token arrives */
  kind?: 'end'
}

export interface PetriAgent {
  id: string
  name: string
  /** Any CSS color – the tile takes a light tint of it */
  color?: string
  /** Its 3×3 mark, row by row (1 = on); seeded by the id when left out */
  mark?: number[]
}

export interface PetriPerson {
  name: string
  /** Image URL */
  photo?: string
}

export interface PetriTransition {
  id: string
  label: string
  col: number
  row: number
  /** Places it takes a token from – it fires only when every one holds a token */
  inputs: string[]
  /** Places it puts a token into */
  outputs: string[]
  agent?: PetriAgent
  /** Makes it a step that waits for this person's approval */
  person?: PetriPerson
}

/** idle → (approval) → ready → taking → working → giving → done */
export type PetriPhase = 'idle' | 'approval' | 'ready' | 'taking' | 'working' | 'giving' | 'done'

export const PALETTE = ['#13b3a0', '#ee3e9e', '#a651f0', '#0060e2', '#e8b000', '#2fb766']

// Grid geometry in px, at the net's own size
export const COL = 132
export const ROW = 118
export const PAD_X = 48
export const PAD_TOP = 64
export const PAD_BOTTOM = 64
export const CARD_W = 172
export const CARD_H = 94
export const PLACE = 28

export const xOf = (col: number) => PAD_X + col * COL
export const yOf = (row: number) => PAD_TOP + row * ROW

/** An elbow from (x1, y1) to (x2, y2): across, down at the middle, across – with small rounded corners */
export function arcPath(x1: number, y1: number, x2: number, y2: number) {
  if (Math.abs(y2 - y1) < 0.5) return `M${x1} ${y1}H${x2}`
  const xm = (x1 + x2) / 2
  const r = Math.min(8, Math.abs(y2 - y1) / 2, Math.abs(xm - x1))
  const dy = y2 > y1 ? r : -r
  return `M${x1} ${y1}H${xm - r}Q${xm} ${y1} ${xm} ${y1 + dy}V${y2 - dy}Q${xm} ${y2} ${xm + r} ${y2}H${x2}`
}

/** A 3×3 pixel pattern seeded by the agent's id, mirrored left to right – never fewer than five squares */
export function markCells(id: string) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  for (let k = 0; k < 64; k++) {
    const bits = (h >> (k % 26)) & 63
    const cells = [0, 1, 2].flatMap((r) => {
      const a = (bits >> (r * 2)) & 1
      const b = (bits >> (r * 2 + 1)) & 1
      return [a, b, a]
    })
    if (cells.filter(Boolean).length >= 5) return cells
    h = (h * 1103515245 + 12345) >>> 0
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1]
}

// Twinkle order – a diagonal wave from the top left
export const WAVE = [0, 120, 240, 120, 240, 360, 240, 360, 480]
