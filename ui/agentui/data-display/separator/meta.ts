import type { ComponentMeta } from '../../../types'

export default {
  name: 'Separator',
  description: 'A thin line between groups – across or upright between tools, an optional word in its middle like "or" or "Earlier", decorative or a real separator for screen readers.',
  category: 'Data display',
  tier: 'free',
  stage: { height: 480, padding: '40px 24px', phone: { height: 480, padding: '24px 12px' } },
} satisfies ComponentMeta
