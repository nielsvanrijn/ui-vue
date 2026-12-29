import type { ComponentMeta } from '../../../types'
import { LIQUID_POOL_SUPPORT } from '../../effects/liquid-pool/support'

export default {
  name: 'Lights · B',
  description: 'The lights of a house as tiles: press one and warm light wells up from your finger until it fills the room, drag for the brightness, and "All off" draws the light out of every room at once.',
  category: 'Showcase',
  group: 'Liquid pool',
  support: LIQUID_POOL_SUPPORT,
  stage: { height: 640, phone: { height: 760 } },
} satisfies ComponentMeta
