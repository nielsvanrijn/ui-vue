import type { ComponentMeta } from '../../../types'
import { FROST_SUPPORT } from '../../effects/frost/support'

export default {
  name: 'Pause subscription · B',
  description: 'Put a subscription on ice month by month: every upcoming payment is a tile, pressing one freezes it solid and pressing it again lets it drip free, while the total follows. Drag across to freeze several.',
  category: 'Showcase',
  group: 'Frost',
  support: FROST_SUPPORT,
  stage: { height: 620, phone: { height: 680 } },
} satisfies ComponentMeta
