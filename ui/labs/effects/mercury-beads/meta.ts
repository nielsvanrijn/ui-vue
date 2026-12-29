import type { ComponentMeta } from '../../../types'
import { MERCURY_BEADS_SUPPORT } from './support'

export default {
  name: 'Mercury beads',
  description: 'A skin of liquid metal on any control: a press breaks it into mercury beads that roll out, run back together and close again under a label that stays put.',
  category: 'Effects',
  support: MERCURY_BEADS_SUPPORT,
  stage: { height: 720, phone: { height: 780 } },
} satisfies ComponentMeta
