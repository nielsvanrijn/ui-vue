import type { ComponentMeta } from '../../../types'

export default {
  name: 'Text Area',
  description: 'The multi-line twin of the Text Field – grows with the text, a character count, a button for more room and ⌘ Enter to send.',
  category: 'Inputs',
  tier: 'free',
  stage: { height: 600, padding: '40px 24px', phone: { height: 600, padding: '120px 12px 24px' } },
} satisfies ComponentMeta
