import type { ComponentMeta } from '../../../types'

export default {
  name: 'Judge Bracket',
  description: 'How an LLM judge picks the best of several attempts, as a tournament – two answers at a time, the preferred one moves on, and every match opens both side by side with why.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 800, tablet: { height: 0, padding: '45px 12px' }, phone: { padding: '52px 12px' } },
} satisfies ComponentMeta
