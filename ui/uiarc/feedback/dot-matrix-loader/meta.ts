import type { ComponentMeta } from '../../../types'

export default {
  name: 'Dot matrix loader',
  description: 'A grid of dots that plays a pattern while waiting, fills as progress arrives and resolves into a check or a cross.',
  category: 'Feedback',
  tier: 'pro',
  stage: { height: 520, phone: { height: 480 } },
} satisfies ComponentMeta
