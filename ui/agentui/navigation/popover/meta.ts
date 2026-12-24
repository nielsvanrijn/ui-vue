import type { ComponentMeta } from '../../../types'

export default {
  name: 'Popover',
  description: 'A small floating card attached to its trigger – a title and quiet line, any content, flips to stay on screen, closes on a press outside or Escape and hands the focus back.',
  category: 'Navigation',
  tier: 'free',
  stage: { tablet: { padding: '72px 24px 40px' }, phone: { height: 520, padding: '120px 12px 24px' } },
} satisfies ComponentMeta
