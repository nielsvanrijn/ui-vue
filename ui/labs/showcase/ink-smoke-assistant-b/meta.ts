import type { ComponentMeta } from '../../../types'
import { INK_SUPPORT } from '../../effects/ink-smoke/support'

export default {
  name: 'Rewrite assistant · B',
  description: 'A message field with an assistant in it: smoke winds round its mark while it thinks, then your sentence goes up in smoke and the new one settles out of it.',
  category: 'Showcase',
  group: 'Ink and smoke',
  support: INK_SUPPORT,
  stage: { height: 520, phone: { height: 560 } },
} satisfies ComponentMeta
