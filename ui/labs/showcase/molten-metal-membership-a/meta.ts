import type { ComponentMeta } from '../../../types'
import { MOLTEN_METAL_SUPPORT } from '../../effects/molten-metal/support'

export default {
  name: 'Membership · A',
  description: 'A club pass sealed with a bead of metal: press the seal to check in, and the visit that reaches the next tier turns its copper into silver, or its silver into gold.',
  category: 'Showcase',
  group: 'Molten metal',
  support: MOLTEN_METAL_SUPPORT,
  stage: { height: 720, phone: { height: 680 } },
} satisfies ComponentMeta
