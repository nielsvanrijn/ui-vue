import type { ComponentMeta } from '../../../types'
import { MERCURY_BEADS_SUPPORT } from '../../effects/mercury-beads/support'

export default {
  name: 'Reward · B',
  description: 'A thank-you after an order: loose beads run together into a metal coupon, and a press breaks it open over the code inside, while the metal gathers again in the copy button.',
  category: 'Showcase',
  group: 'Mercury beads',
  support: MERCURY_BEADS_SUPPORT,
  stage: { height: 640, phone: { height: 620 } },
} satisfies ComponentMeta
