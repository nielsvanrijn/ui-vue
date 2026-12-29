import type { ComponentMeta } from '../../../types'
import { TOPOGRAPHY_SUPPORT } from '../../effects/topography/support'

export default {
  name: 'Place picker · A',
  description: 'Choose a place on a survey map: a peak pushes up under the pin and counts its height, and a trail draws itself from where you are.',
  category: 'Showcase',
  group: 'Topography',
  support: TOPOGRAPHY_SUPPORT,
  stage: { height: 660, phone: { height: 680 } },
} satisfies ComponentMeta
