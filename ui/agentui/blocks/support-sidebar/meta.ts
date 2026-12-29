import type { ComponentMeta } from '../../../types'

export default {
  name: 'Support Sidebar',
  description: 'The side menu of a support inbox shared with an AI agent – queues, views that fold open as a tree, channels as brand tiles, who\'s online, and replies against their SLA.',
  category: 'Blocks',
  group: 'Sidebars',
  tier: 'pro',
  stage: { block: true, height: 632, padding: '28px 24px', tablet: { height: 632, padding: '28px 24px' }, phone: { height: 716, padding: '52px 12px 24px' } },
} satisfies ComponentMeta
