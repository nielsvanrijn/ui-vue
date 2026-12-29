import type { Support } from '../../../device'

/** Without WebGL 2 the dust is moved and drawn here, and the lens may be left with a glow */
export const PSYCHIC_SUPPORT: Support = { needs: ['webgl2'], without: 'lighter', slow: 'lighter' }
