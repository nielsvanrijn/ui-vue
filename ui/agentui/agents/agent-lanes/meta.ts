import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Lanes',
  description: 'Where every agent is right now – a live timeline with a lane per agent, tasks growing into "now", hand-offs drawn between agents and approvals right on the block.',
  category: 'Agents',
  tier: 'pro',
  stage: { tablet: { height: 0, padding: '120px 12px 16px' }, phone: { padding: '120px 12px 16px' } },
} satisfies ComponentMeta
