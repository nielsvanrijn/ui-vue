import type { ComponentMeta } from '../../../types'

export default {
  name: 'Tree table',
  description: 'A table with nested rows: checkboxes that follow through every level, sorting that keeps the tree, and children that load when a row opens.',
  category: 'Data display',
  tier: 'free',
  stage: { height: 590, phone: { height: 620 } },
} satisfies ComponentMeta
