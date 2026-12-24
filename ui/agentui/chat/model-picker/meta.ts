import type { ComponentMeta } from '../../../types'

export default {
  name: 'Model Picker',
  description: 'The model menu of an AI chat – point at a model and its speed, quality and cost bars fill, switch on extended thinking and its effort unfolds, with first-token time and price.',
  category: 'Chat',
  tier: 'pro',
  stage: { height: 600, tablet: { height: 0, padding: '120px 16px 24px' }, phone: { padding: '120px 16px 24px' } },
} satisfies ComponentMeta
