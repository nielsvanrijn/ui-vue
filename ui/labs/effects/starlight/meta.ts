import type { ComponentMeta } from '../../../types'
import { STARLIGHT_SUPPORT } from './support'

export default {
  name: 'Starlight',
  description: 'Starlight as gold dust with weight: a star skips along the top edge, its dust falls like sifted powder, piles up on the element, slides off the corners and glitters until a breath of wind takes it.',
  category: 'Effects',
  support: STARLIGHT_SUPPORT,
  stage: { height: 600, phone: { height: 680 } },
} satisfies ComponentMeta
