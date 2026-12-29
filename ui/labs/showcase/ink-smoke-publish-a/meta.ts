import type { ComponentMeta } from '../../../types'
import { INK_SUPPORT } from '../../effects/ink-smoke/support'

export default {
  name: 'Ink cover · A',
  description: 'A note composer that paints its own cover: on Publish, drops of ink fall on the blank paper, unfold into each other and dry there, so every note gets a cover of its own.',
  category: 'Showcase',
  group: 'Ink and smoke',
  support: INK_SUPPORT,
  stage: { height: 640, phone: { height: 620 } },
} satisfies ComponentMeta
