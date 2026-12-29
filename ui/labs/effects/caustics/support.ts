import type { Support } from '../../../device'

/** Without float targets the light is a still picture */
export const CAUSTICS_SUPPORT: Support = { needs: ['webgl2', 'float-targets'], without: 'lighter', slow: 'lighter' }
