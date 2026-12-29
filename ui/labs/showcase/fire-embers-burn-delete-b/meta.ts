import type { ComponentMeta } from '../../../types'
import { FIRE_SUPPORT } from '../../effects/fire-embers/support'

export default {
  name: 'Burn to delete · B',
  description: 'A one-time secret that burns after reading: revealing it lights a fuse along the top edge, and when the flame reaches the corner the note burns down.',
  category: 'Showcase',
  group: 'Fire and embers',
  support: FIRE_SUPPORT,
  stage: { height: 620, phone: { height: 600 } },
} satisfies ComponentMeta
