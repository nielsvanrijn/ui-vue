import type { Support } from '../../../device'

/** Without WebGL 2 the bead is a CSS gradient. Light enough for a slow device as it is */
export const MOLTEN_METAL_SUPPORT: Support = { needs: ['webgl2'], without: 'lighter' }
