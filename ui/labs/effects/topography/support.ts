import type { Support } from '../../../device'

/** Without WebGL 2 the lines are straight pieces in 2D */
export const TOPOGRAPHY_SUPPORT: Support = { needs: ['webgl2'], without: 'lighter', slow: 'lighter' }
