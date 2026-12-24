import type { ComponentMeta } from '../../../types'

export default {
  name: 'Response Stream',
  description: 'One agent answer through every state – words streaming in, stopped and continued from the exact word, failed and retried from there, done – with steer and queued messages.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 460, phone: { height: 460 } },
} satisfies ComponentMeta
