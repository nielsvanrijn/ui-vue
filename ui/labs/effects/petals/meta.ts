import type { ComponentMeta } from '../../../types'
import { PETALS_SUPPORT } from './support'

export default {
  name: 'Bloom and petals',
  description: 'Flowers open round any element, cherry blossom in clusters or a climbing rose that winds round its edge, drop their petals on a gust that streams around it, and come to rest on its top edge. Light and dark and reduced motion.',
  category: 'Effects',
  support: PETALS_SUPPORT,
  stage: { height: 600, phone: { height: 680 } },
} satisfies ComponentMeta
