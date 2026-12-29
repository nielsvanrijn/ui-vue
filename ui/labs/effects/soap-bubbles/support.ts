import { levelOf, type Support } from '../../../device'

/** Without WebGL 2 the bubbles are drawn clear with a coloured rim */
export const BUBBLES_SUPPORT = { needs: ['webgl2'], without: 'lighter', slow: 'lighter' } satisfies Support

/** How finely bubbles are drawn */
export interface Grade {
  /** Canvas px per layout px at most */
  density: number
  /** Least ms between two pictures; 0 draws every frame */
  gap: number
  /** Share of the droplets, and how much larger each one is */
  mist: number
  drop: number
  /** Share of a preset's blown bubbles */
  count: number
}

export const FULL: Grade = { density: 2, gap: 0, mist: 1, drop: 1, count: 1 }
// The gap lies a little under a 60th of a second, so a frame that comes early still counts
const LIGHTER: Grade = { density: 1.5, gap: 12.5, mist: 0.5, drop: 1.4, count: 0.75 }

export const gradeOf = () => levelOf(BUBBLES_SUPPORT) === 'lighter' ? LIGHTER : FULL
