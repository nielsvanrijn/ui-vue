import type { ComponentMeta } from '../../../types'

export default {
  name: 'Model Usage',
  description: 'How much each AI company\'s models were used – one stacked bar per company with a segment per model, switch between tokens, cost and requests, and see what it all went into.',
  category: 'Data display',
  tier: 'pro',
  stage: { height: 640, tablet: { height: 600 }, phone: { height: 600 } },
} satisfies ComponentMeta
