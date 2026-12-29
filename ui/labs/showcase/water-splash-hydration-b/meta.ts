import type { ComponentMeta } from '../../../types'
import { WATER_SUPPORT } from '../../effects/water-splash/support'

export default {
  name: 'Hydration · B',
  description: 'A row of glasses that works like a rating: tap one to fill up to it, each spilling over its rim in turn, and tap again to let it drip empty. A full row sends a wave through all of them.',
  category: 'Showcase',
  group: 'Water splash',
  support: WATER_SUPPORT,
  stage: { height: 480, phone: { height: 460 } },
} satisfies ComponentMeta
