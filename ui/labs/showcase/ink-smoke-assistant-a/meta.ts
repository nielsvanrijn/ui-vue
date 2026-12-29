import type { ComponentMeta } from '../../../types'
import { INK_SUPPORT } from '../../effects/ink-smoke/support'

export default {
  name: 'Voice assistant · A',
  description: 'A voice button whose smoke tells you what it is doing: a quiet wisp when idle, fuller as you speak, winding round while it thinks, until the answer settles out of it.',
  category: 'Showcase',
  group: 'Ink and smoke',
  support: INK_SUPPORT,
  stage: { height: 600, phone: { height: 580 } },
} satisfies ComponentMeta
