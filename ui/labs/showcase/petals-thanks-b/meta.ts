import type { ComponentMeta } from '../../../types'
import { PETALS_SUPPORT } from '../../effects/petals/support'

export default {
  name: 'Thank you · B',
  description: 'A thank-you card from a colleague: open the cover and a rose climbs round the note and stays; send some back and a gust takes the petals along.',
  support: PETALS_SUPPORT,
  category: 'Showcase',
  group: 'Bloom and petals',
  stage: { height: 580, phone: { height: 580 } },
} satisfies ComponentMeta
