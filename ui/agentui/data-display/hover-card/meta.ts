import type { ComponentMeta } from '../../../types'

export default {
  name: 'Hover Card',
  description: 'A preview of what a link or name points to – opens after a short rest of the pointer or on keyboard focus, stays while you move into it, never on touch, flips to stay on screen.',
  category: 'Data display',
  tier: 'free',
  stage: { height: 500, padding: '64px 24px 40px', align: 'start', phone: { height: 500, padding: '48px 12px 24px' } },
} satisfies ComponentMeta
