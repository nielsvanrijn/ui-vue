import type { ComponentMeta } from '../../../types'
import { FIRE_SUPPORT } from '../../effects/fire-embers/support'

export default {
  name: 'Burn to delete · A',
  description: 'A file list where delete burns the row away: a ragged, charred front eats it from the bin to the far end, the list closes up, and undo brings the row back.',
  category: 'Showcase',
  group: 'Fire and embers',
  support: FIRE_SUPPORT,
  stage: { height: 600, phone: { height: 580 } },
} satisfies ComponentMeta
