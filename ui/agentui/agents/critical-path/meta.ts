import type { ComponentMeta } from '../../../types'

export default {
  name: 'Critical Path',
  description: 'An agent run\'s spans on a timeline, one lane per agent – the critical path in full tint, and drag a span to see a what-if.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 560, tablet: { height: 0 }, phone: { height: 560 } },
} satisfies ComponentMeta
