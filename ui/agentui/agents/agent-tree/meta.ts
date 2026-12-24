import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Tree',
  description: 'Who started whom – an orchestrator and its sub-agents as a live tree, with status, cost and time on every card, costs rolling up each branch, and branches that fold to one line.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 760, tablet: { height: 0, padding: '45px 12px' }, phone: { padding: '52px 12px' } },
} satisfies ComponentMeta
