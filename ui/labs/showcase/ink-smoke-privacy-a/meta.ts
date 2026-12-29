import type { ComponentMeta } from '../../../types'
import { INK_SUPPORT } from '../../effects/ink-smoke/support'

export default {
  name: 'Privacy mode',
  description: 'An account card with an eye that hides what is private: every amount goes up in smoke, nearest the eye first, and curls back when you open it.',
  category: 'Showcase',
  group: 'Ink and smoke',
  support: INK_SUPPORT,
  stage: { height: 640, phone: { height: 600 } },
} satisfies ComponentMeta
