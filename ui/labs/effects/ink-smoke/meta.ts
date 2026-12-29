import type { ComponentMeta } from '../../../types'
import { INK_SUPPORT } from './support'

export default {
  name: 'Ink and smoke',
  description: 'Billowing ink: a real fluid simulated on the GPU and lit as a volume, so a drop unfolds into plumes with bright folds and deep shadows, and smoke parts around the element standing in it.',
  category: 'Effects',
  support: INK_SUPPORT,
  stage: { height: 640, phone: { height: 640 } },
} satisfies ComponentMeta
