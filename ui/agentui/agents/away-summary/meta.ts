import type { ComponentMeta } from '../../../types'

export default {
  name: 'Away Summary',
  description: 'The “While you were away” card for a chat thread – how long you were gone, what needs you, what failed and what’s done, with one action per row.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 720, padding: '24px', tablet: { height: 620, padding: '24px 12px 12px' }, phone: { height: 620, padding: '24px 12px 12px' } },
} satisfies ComponentMeta
