import type { ComponentMeta } from '../../../types'

export default {
  name: 'Platform Sidebar',
  description: 'The flat side menu of an AI platform – the app or its assistant on top, environments as gradient squares with how their last deploy stands, and the month\'s GPU hours as a ring.',
  category: 'Blocks',
  group: 'Sidebars',
  tier: 'pro',
  stage: { block: true, height: 632, padding: '28px 24px', tablet: { height: 632, padding: '28px 24px' }, phone: { height: 716, padding: '52px 12px 24px' } },
} satisfies ComponentMeta
