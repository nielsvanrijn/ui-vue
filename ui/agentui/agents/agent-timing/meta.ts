import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Timing',
  description: 'An agent run as a timing diagram – a signal line per agent that steps up when it thinks or calls a tool, with hand-offs drawn straight between rows.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 600, tablet: { height: 0, padding: '45px 12px 12px' }, phone: { padding: '52px 12px 12px' } },
} satisfies ComponentMeta
