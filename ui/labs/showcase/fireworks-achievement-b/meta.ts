import type { ComponentMeta } from '../../../types'
import { FIREWORKS_SUPPORT } from '../../effects/fireworks/support'

export default {
  name: 'Level badge · B',
  description: 'A hexagonal level badge whose edge is the XP bar. Every gain pops at the tip of the bar; filling it rolls the number over and sends up a full show above the badge.',
  category: 'Showcase',
  group: 'Fireworks',
  support: FIREWORKS_SUPPORT,
  stage: { height: 620, phone: { height: 600 } },
} satisfies ComponentMeta
