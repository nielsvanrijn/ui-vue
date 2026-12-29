import type { ComponentMeta } from '../../../types'
import { MERCURY_BEADS_SUPPORT } from '../../effects/mercury-beads/support'

export default {
  name: 'Quote · A',
  description: 'An exchange price that holds for a moment, on liquid metal: when it runs out the price breaks into beads and closes again as the new one, and once you take it, it turns to gold and stays.',
  category: 'Showcase',
  group: 'Mercury beads',
  support: MERCURY_BEADS_SUPPORT,
  stage: { height: 760, phone: { height: 720 } },
} satisfies ComponentMeta
