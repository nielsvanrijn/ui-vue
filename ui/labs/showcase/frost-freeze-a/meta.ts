import type { ComponentMeta } from '../../../types'
import { FROST_SUPPORT } from '../../effects/frost/support'

export default {
  name: 'Freeze card · A',
  description: 'The freeze switch of a banking app, taken literally: the card loses its colour and is locked inside a block of ice, growing from the switch, and unfreezing breaks it out again.',
  category: 'Showcase',
  group: 'Frost',
  support: FROST_SUPPORT,
  stage: { height: 680, phone: { height: 660 } },
} satisfies ComponentMeta
