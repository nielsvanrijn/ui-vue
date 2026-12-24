import type { ComponentMeta } from '../../../types'

export default {
  name: 'Memory Graph',
  description: 'An agent in the middle with what it remembers and the tools it can reach in a ring around it – every memory a card with its source, a light running to each tool it uses.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 730, tablet: { height: 1200 }, phone: { height: 1200 } },
} satisfies ComponentMeta
