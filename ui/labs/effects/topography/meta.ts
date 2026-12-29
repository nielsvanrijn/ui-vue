import type { ComponentMeta } from '../../../types'
import { TOPOGRAPHY_SUPPORT } from './support'

export default {
  name: 'Topography',
  description: 'A living contour map behind any content: lines on a slowly drifting terrain bend round your text, and a new peak pushes up under a target. As a survey map every fifth line is heavier and carries its elevation. Fixed by seed, light and dark and reduced motion.',
  category: 'Effects',
  support: TOPOGRAPHY_SUPPORT,
  stage: { height: 640, phone: { height: 640 } },
} satisfies ComponentMeta
