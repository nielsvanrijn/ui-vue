import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Handoff',
  description: 'A task passed from agent to agent like a relay – at every handoff what went along to the next one, and what got lost on the way.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 700, tablet: { height: 0, padding: '45px 12px' }, phone: { padding: '52px 12px' } },
} satisfies ComponentMeta
