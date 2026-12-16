import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Router',
  description: 'A router agent sorting incoming requests to the agents that handle them – a light runs to the chosen agent with a confidence, and unsure requests go to a person.',
  category: 'Agents',
  tier: 'pro',
  source: 'https://www.affectui.com/components/agent-router',
} satisfies ComponentMeta
