import type { ComponentMeta } from '../../../types'
import { LASERS_SUPPORT } from './support'

export default {
  name: 'Lasers',
  description: 'A thin laser that comes in from the side you click, runs through that point and bends through the element as if it were glass, with glitter inside and faint reflections; or pulses that strike right there. In any colour.',
  category: 'Effects',
  support: LASERS_SUPPORT,
  stage: { height: 600, phone: { height: 660 } },
} satisfies ComponentMeta
