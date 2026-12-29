import type { ComponentMeta } from '../../../types'
import { LIQUID_POOL_SUPPORT } from '../../effects/liquid-pool/support'

export default {
  name: 'Record · B',
  description: 'An LP pressed in oil, with grooves and a paper label: press it and the label turns while the colours flow with the music; press again and both slow down and stand still, just as the sound does.',
  category: 'Showcase',
  group: 'Liquid pool',
  support: LIQUID_POOL_SUPPORT,
  stage: { height: 600, phone: { height: 760 } },
} satisfies ComponentMeta
