import type { ComponentMeta } from '../../../types'
import { PETALS_SUPPORT } from '../../effects/petals/support'

export default {
  name: 'Thank you · A',
  description: 'A tip for a creator: the send button flowers while the tip is on its way, fuller for a larger amount, and a gust takes the petals down to the creator, where they come to rest.',
  support: PETALS_SUPPORT,
  category: 'Showcase',
  group: 'Bloom and petals',
  stage: { height: 640, phone: { height: 620 } },
} satisfies ComponentMeta
