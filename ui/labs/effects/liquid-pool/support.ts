import type { Support } from '../../../device'

/** Without WebGL 2 the pool is cut from a CSS gradient */
export const LIQUID_POOL_SUPPORT: Support = { needs: ['webgl2'], without: 'lighter', slow: 'lighter' }
