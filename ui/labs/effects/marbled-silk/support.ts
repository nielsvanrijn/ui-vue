import type { Support } from '../../../device'

/** Without WebGL it is a still gradient in the same colours */
export const MARBLED_SILK_SUPPORT: Support = { needs: ['webgl2'], without: 'lighter', slow: 'lighter' }
