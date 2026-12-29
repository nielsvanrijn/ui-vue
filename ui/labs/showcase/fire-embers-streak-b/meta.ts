import type { ComponentMeta } from '../../../types'
import { FIRE_SUPPORT } from '../../effects/fire-embers/support'

export default {
  name: 'Streak counter',
  description: 'A habit tracker as a row of torches: every pillar is as tall as its streak, burns in its own colour once done today and only glimmers while it is at risk.',
  category: 'Showcase',
  group: 'Fire and embers',
  support: FIRE_SUPPORT,
  stage: { height: 600, phone: { height: 580 } },
} satisfies ComponentMeta
