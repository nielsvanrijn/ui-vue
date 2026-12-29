import type { Support } from '../../../device'

/** Without WebGL 2 the paper is drawn flat */
export const CONFETTI_SUPPORT: Support = { needs: ['webgl2'], without: 'lighter', slow: 'lighter' }
