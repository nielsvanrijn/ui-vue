import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Recap',
  description: 'What the agents did while you were away – the night as a small chart with a peak per event, then a board of what needs you, what failed and what\'s done, acted on right on the card.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 640, tablet: { height: 0, padding: '16px 12px' }, phone: { padding: '16px 12px' } },
} satisfies ComponentMeta
