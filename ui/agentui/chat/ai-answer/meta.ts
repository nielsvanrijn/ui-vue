import type { ComponentMeta } from '../../../types'

export default {
  name: 'AI Answer',
  description: 'Streamed answer with source cards, citation chips that preview their source, copy, regenerate, feedback and follow-ups.',
  category: 'Chat',
  tier: 'pro',
  stage: { height: 780, padding: '48px 32px', align: 'start', tablet: { height: 0, padding: '52px 12px 16px' }, phone: { padding: '52px 12px 16px' } },
} satisfies ComponentMeta
