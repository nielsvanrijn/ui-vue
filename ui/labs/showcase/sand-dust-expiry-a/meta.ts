import type { ComponentMeta } from '../../../types'
import { SAND_SUPPORT } from '../../effects/sand-dust/support'

export default {
  name: 'Running out',
  description: 'A limited offer that loses sand as its time runs out, faster towards the end, and crumbles at zero; claiming it in time stops the sand and blows the dust off.',
  category: 'Showcase',
  group: 'Sand and dust',
  support: SAND_SUPPORT,
  stage: { height: 640, phone: { height: 640 } },
} satisfies ComponentMeta
