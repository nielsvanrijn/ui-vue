import type { ComponentMeta } from '../../../types'
import { CONFETTI_SUPPORT } from './support'

export default {
  name: 'Confetti',
  description: 'Real paper that rolls, flashes in the light and flutters down, some of it onto the element: a burst from the button, a shower from above, or a pop with curling streamers.',
  category: 'Effects',
  support: CONFETTI_SUPPORT,
  stage: { height: 720, phone: { height: 760 } },
} satisfies ComponentMeta
