import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Router',
  description: 'A router agent sorting incoming requests to the agents that handle them – a light runs to the chosen agent with a confidence, and unsure requests go to a person.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 760, tablet: { padding: '56px 12px 16px' }, phone: { height: 760, padding: '56px 12px 16px' } },
} satisfies ComponentMeta
