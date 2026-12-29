import type { ComponentMeta } from '../../../types'
import { SPARKS_SUPPORT } from '../../effects/electric-sparks/support'

export default {
  name: 'Upgrade to Pro · B',
  description: 'A pricing card you slide to upgrade: the current closes round the card, lights up each feature on its way and goes off at the end.',
  category: 'Showcase',
  group: 'Electric sparks',
  support: SPARKS_SUPPORT,
  stage: { height: 640, phone: { height: 620 } },
} satisfies ComponentMeta
