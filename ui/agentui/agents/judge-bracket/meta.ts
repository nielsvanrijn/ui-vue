import type { ComponentMeta } from '../../../types'

export default {
  name: 'Judge Bracket',
  description: 'How an LLM judge picks the best of several attempts, as a tournament – two answers at a time, the preferred one moves on, and every match opens both side by side with why.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 800 },
} satisfies ComponentMeta
