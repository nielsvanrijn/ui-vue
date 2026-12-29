import type { ComponentMeta } from '../../../types'
import { INK_SUPPORT } from '../../effects/ink-smoke/support'

export default {
  name: 'Ink announcement · B',
  description: 'A short post that soaks up its own ink: from the Publish button it runs through the whole card, and the words turn white exactly where the ink has reached them.',
  category: 'Showcase',
  group: 'Ink and smoke',
  support: INK_SUPPORT,
  stage: { height: 480, phone: { height: 480 } },
} satisfies ComponentMeta
