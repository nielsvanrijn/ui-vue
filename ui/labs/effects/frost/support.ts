import type { Support } from '../../../device'

/** Without WebGL 2 only a cold outline is left */
export const FROST_SUPPORT: Support = { needs: ['webgl2'], without: 'lighter', slow: 'lighter' }
