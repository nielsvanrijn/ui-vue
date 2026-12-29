import type { ComponentMeta } from '../../../types'
import { STARLIGHT_SUPPORT } from '../../effects/starlight/support'

export default {
  name: 'Star review · A',
  description: 'A review card whose stars light up one by one and sprinkle gold dust over the comment field; a full score also sends a star over the card, landing on its top edge.',
  category: 'Showcase',
  group: 'Starlight',
  support: STARLIGHT_SUPPORT,
  stage: { height: 640, phone: { height: 600 } },
} satisfies ComponentMeta
