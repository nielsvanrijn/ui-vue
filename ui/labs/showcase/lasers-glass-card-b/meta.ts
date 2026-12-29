import type { ComponentMeta } from '../../../types'
import { LASERS_SUPPORT } from '../../effects/lasers/support'

export default {
  name: 'Glass card · B',
  description: 'Personalise a glass card: type a name, pick a light, and the laser cuts it into the glass one character at a time, each glowing until it has cooled.',
  category: 'Showcase',
  group: 'Lasers',
  support: LASERS_SUPPORT,
  stage: { height: 620, phone: { height: 600 } },
} satisfies ComponentMeta
