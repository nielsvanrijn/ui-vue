import type { ComponentMeta } from '../../../types'
import { TOPOGRAPHY_SUPPORT } from '../../effects/topography/support'

export default {
  name: 'Climb · A',
  description: 'A setup flow as a route on a survey map: every finished step raises a peak under its camp, each higher than the last, and the trail walks on to the next one.',
  category: 'Showcase',
  group: 'Topography',
  support: TOPOGRAPHY_SUPPORT,
  stage: { height: 620, phone: { height: 740 } },
} satisfies ComponentMeta
