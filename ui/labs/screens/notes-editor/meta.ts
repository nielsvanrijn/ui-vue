import type { ComponentMeta } from '../../../types'
import { INK_SUPPORT } from '../../effects/ink-smoke/support'

export default {
  name: 'Notes editor',
  description: 'A writing app for a small team: publishing pours an ink cover for the document, and private sections disappear under ink.',
  category: 'Screens',
  group: 'App screens',
  support: INK_SUPPORT,
} satisfies ComponentMeta
