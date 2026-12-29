import type { ComponentMeta } from '../../../types'
import { WATER_SUPPORT } from '../../effects/water-splash/support'

export default {
  name: 'Hydration · A',
  description: 'A water intake widget that is its own glass: every drink falls in as a drop, splashes and raises the level, until the card itself spills over at the goal.',
  category: 'Showcase',
  group: 'Water splash',
  support: WATER_SUPPORT,
  stage: { height: 600, phone: { height: 580 } },
} satisfies ComponentMeta
