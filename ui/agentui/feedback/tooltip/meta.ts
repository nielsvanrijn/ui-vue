import type { ComponentMeta } from '../../../types'

export default {
  name: 'Tooltip',
  description: 'A small dark label for one control – shows on hover after a short wait and at once under keyboard focus, neighbours follow instantly, an optional shortcut inside, flips on screen.',
  category: 'Feedback',
  tier: 'free',
  stage: { height: 480, padding: '40px 24px', phone: { height: 480, padding: '120px 12px 24px' } },
} satisfies ComponentMeta
