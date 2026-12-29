import type { ComponentMeta } from '../../../types'
import { TOPOGRAPHY_SUPPORT } from '../../effects/topography/support'

export default {
  name: 'Climb · B',
  description: 'A checklist beside its own hill: every finished task draws the contour lines tighter and higher round the count, and unticking one lets the hill sink again.',
  category: 'Showcase',
  group: 'Topography',
  support: TOPOGRAPHY_SUPPORT,
  stage: { height: 600, phone: { height: 760 } },
} satisfies ComponentMeta
