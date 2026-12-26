import type { ComponentMeta } from '../../../types'

export default {
  name: 'Inline Diff',
  description: 'AI edits to prose shown inline – struck and added words you accept or reject one by one, with keys, a popover and undo.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 440, tablet: { height: 500, padding: '45px 16px' }, phone: { height: 500 } },
} satisfies ComponentMeta
