import type { ComponentMeta } from '../../../types'
import { TOPOGRAPHY_SUPPORT } from '../../effects/topography/support'

export default {
  name: 'Place picker · B',
  description: 'A hero for a handful of destinations: the contour lines keep clear of the name, and with every choice the land shifts into another landscape.',
  category: 'Showcase',
  group: 'Topography',
  support: TOPOGRAPHY_SUPPORT,
  stage: { height: 640, phone: { height: 600 } },
} satisfies ComponentMeta
