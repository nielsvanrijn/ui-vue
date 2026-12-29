import type { Support } from '../../../device'

/** Without float targets soft puffs take the place of the fluid */
export const INK_SUPPORT = { needs: ['webgl2', 'float-targets'], without: 'lighter', slow: 'lighter' } satisfies Support

/** How finely the ink is computed and drawn */
export interface Grade {
  /** The picture gets no sharper than this: px per layout px, and px in all */
  density: number
  area: number
  /** Least size of a flow cell in px, and most cells */
  cell: number
  cells: number
  /** Ink cells per px at most, and in all */
  fine: number
  inks: number
}

export const FULL: Grade = { density: 2, area: 1600000, cell: 3, cells: 26000, fine: 1.5, inks: 420000 }
export const LIGHTER: Grade = { density: 1.25, area: 500000, cell: 4, cells: 13000, fine: 1, inks: 170000 }

/** What may change halfway a burst, as nobody sees it switch */
export interface Pace {
  /** Least seconds per step of the flow */
  step: number
  /** Least ms between two pictures in action and at rest; 0 draws every frame */
  gap: number
  rest: number
  /** Passes that solve the pressure */
  solves: number
}

// A little under the time they stand for, so a frame that comes early still counts
export const FULL_PACE: Pace = { step: 0.0125, gap: 0, rest: 0, solves: 8 }
export const LIGHTER_PACE: Pace = { step: 0.028, gap: 12.5, rest: 28, solves: 5 }
