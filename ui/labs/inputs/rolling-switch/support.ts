import type { Support } from '../../../device'

/** Without WebGL it is a plain switch */
export const ROLLING_SWITCH_SUPPORT: Support = { needs: ['webgl2'], without: 'lighter', slow: 'lighter' }
