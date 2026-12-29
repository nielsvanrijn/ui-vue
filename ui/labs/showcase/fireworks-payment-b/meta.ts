import type { ComponentMeta } from '../../../types'
import { FIREWORKS_SUPPORT } from '../../effects/fireworks/support'

export default {
  name: 'Order receipt · B',
  description: 'An order confirmation that prints line by line out of a slot. A stamp lands on the total with a pop, and its impact launches a full show from the printer. Press the stamp to celebrate again.',
  category: 'Showcase',
  group: 'Fireworks',
  support: FIREWORKS_SUPPORT,
  stage: { height: 740, phone: { height: 720, padding: '32px 16px' } },
} satisfies ComponentMeta
