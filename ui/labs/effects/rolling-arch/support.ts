import type { Support } from '../../../device'

/** Without WebGL nothing is drawn */
export const ROLLING_ARCH_SUPPORT: Support = { needs: ['webgl2'], without: 'off', slow: 'lighter' }
