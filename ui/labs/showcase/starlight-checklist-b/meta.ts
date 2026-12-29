import type { ComponentMeta } from '../../../types'
import { STARLIGHT_SUPPORT } from '../../effects/starlight/support'

export default {
  name: 'Constellation checklist · B',
  description: 'Guided steps along a path of stars: finishing one draws a thread to the next star, which hops onto the step that opens; the last one draws a constellation around the card.',
  category: 'Showcase',
  group: 'Starlight',
  support: STARLIGHT_SUPPORT,
  stage: { height: 680, phone: { height: 680 } },
} satisfies ComponentMeta
