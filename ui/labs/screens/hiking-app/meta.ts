import type { ComponentMeta } from '../../../types'
import { TOPOGRAPHY_SUPPORT } from '../../effects/topography/support'

export default {
  name: 'Hiking app',
  description: 'A trail app on a phone: pick a trail on a survey map, walk it up from stop to stop and arrive at the top, while someone at home follows along.',
  category: 'Screens',
  group: 'App screens',
  support: TOPOGRAPHY_SUPPORT,
} satisfies ComponentMeta
