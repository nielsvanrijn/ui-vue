import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Findings',
  description: 'A swarm of agents checking something – one calm row per agent with its progress, and their findings sliding into a short feed as they\'re found.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 600, padding: '64px 45px 45px', align: 'start', tablet: { height: 0, padding: '64px 12px 45px' }, phone: { padding: '64px 12px 52px' } },
} satisfies ComponentMeta
