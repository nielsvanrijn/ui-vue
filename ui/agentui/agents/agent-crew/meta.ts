import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Crew',
  description: 'A lead and its sub-agents as one live tree of cards – each card shows what the agent does right now, its context and tools, with handoffs running along the connectors.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 700, tablet: { padding: '56px 12px 16px' }, phone: { height: 700, padding: '56px 12px 16px' } },
} satisfies ComponentMeta
