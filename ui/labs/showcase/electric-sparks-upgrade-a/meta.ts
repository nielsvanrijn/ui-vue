import type { ComponentMeta } from '../../../types'
import { SPARKS_SUPPORT } from '../../effects/electric-sparks/support'

export default {
  name: 'Upgrade to Pro · A',
  description: 'An upgrade button that charges up while the payment runs, discharges when it goes through and shorts out when the card is declined.',
  category: 'Showcase',
  group: 'Electric sparks',
  support: SPARKS_SUPPORT,
  stage: { height: 560, phone: { height: 520 } },
} satisfies ComponentMeta
