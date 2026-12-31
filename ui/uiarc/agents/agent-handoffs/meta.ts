import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent handoffs',
  description: 'Who passed the work to whom: bands of dots between agents and tools, wider for more tokens, to play back or scrub.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 520, phone: { height: 480 } },
} satisfies ComponentMeta
