import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Org Chart',
  description: 'An org chart of people and AI agents – people own agents, reporting lines run between them, and an escalation travels up to the person who owns the agent.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 800, tablet: { height: 0, padding: '45px 12px 12px' }, phone: { height: 800, padding: '52px 12px 12px' } },
} satisfies ComponentMeta
