import type { ComponentMeta } from '../../../types'

export default {
  name: 'Card',
  description: 'The card every screen is built from – header with title, quiet line and an action, content and a footer, the whole card a click target and a gray fill when selected.',
  category: 'Cards',
  tier: 'free',
  stage: { padding: '40px 24px', phone: { height: 520, padding: '24px 12px' } },
} satisfies ComponentMeta
