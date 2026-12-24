import type { ComponentMeta } from '../../../types'

export default {
  name: 'Dialog',
  description: 'A modal window on a dimmed backdrop – content that scrolls under a fixed header and footer, focus kept inside, a sheet on phones, and an AlertDialog to confirm with a red button.',
  category: 'Feedback',
  tier: 'free',
  stage: { phone: { height: 520, padding: '24px 12px' } },
} satisfies ComponentMeta
