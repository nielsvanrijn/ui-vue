import type { ComponentMeta } from '../../../types'
import { FIREWORKS_SUPPORT } from '../../effects/fireworks/support'

export default {
  name: 'Achievement toast · A',
  description: 'A medal drops in with a pop, unfolds into a toast and launches fireworks from its top edge. Rarity sets the colour and the size of the show, and the ring round the medal counts down to dismissal.',
  category: 'Showcase',
  group: 'Fireworks',
  support: FIREWORKS_SUPPORT,
  stage: { height: 560, phone: { height: 540 } },
} satisfies ComponentMeta
