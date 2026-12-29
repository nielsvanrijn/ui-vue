import type { Support } from '../../../device'

/** Without WebGL 2 only a soft halo is drawn */
export const PETALS_SUPPORT: Support = { needs: ['webgl2'], without: 'lighter', slow: 'lighter' }
