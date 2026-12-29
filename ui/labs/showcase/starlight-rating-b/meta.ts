import type { ComponentMeta } from '../../../types'
import { STARLIGHT_SUPPORT } from '../../effects/starlight/support'

export default {
  name: 'Star review · B',
  description: 'A rating summary you can vote in: the star you tap jumps to the matching bar, skips along it in gold dust, and only then does the bar grow and the average move.',
  category: 'Showcase',
  group: 'Starlight',
  support: STARLIGHT_SUPPORT,
  stage: { height: 580, phone: { height: 540 } },
} satisfies ComponentMeta
