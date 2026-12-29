import type { ComponentMeta } from '../../../types'
import { LIQUID_POOL_SUPPORT } from '../../effects/liquid-pool/support'

export default {
  name: 'Ticket · A',
  description: 'An event ticket whose poster is a film of oil: the moving colour proves the ticket is live, and at the door you hold it until the colour has run out under your thumb.',
  category: 'Showcase',
  group: 'Liquid pool',
  support: LIQUID_POOL_SUPPORT,
  stage: { height: 760, phone: { height: 720 } },
} satisfies ComponentMeta
