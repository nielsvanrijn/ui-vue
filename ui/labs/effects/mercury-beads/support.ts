import type { Support } from '../../../device'

/** Without WebGL 2 the skin is a CSS gradient that does not break */
export const MERCURY_BEADS_SUPPORT: Support = { needs: ['webgl2'], without: 'lighter', slow: 'lighter' }
