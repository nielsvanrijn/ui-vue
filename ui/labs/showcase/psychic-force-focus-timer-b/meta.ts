import type { ComponentMeta } from '../../../types'
import { PSYCHIC_SUPPORT } from '../../effects/psychic-force/support'

export default {
  name: 'Focus timer · B',
  description: 'A do-not-disturb control with a real force field: while it is on, notifications fly in, hit the aura with a pulse at that very spot and bounce off; switch it off and everything held back drops through.',
  category: 'Showcase',
  group: 'Psychic force',
  support: PSYCHIC_SUPPORT,
  stage: { height: 560, phone: { height: 560 } },
} satisfies ComponentMeta
