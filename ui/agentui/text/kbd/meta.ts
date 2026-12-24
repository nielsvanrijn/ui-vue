import type { ComponentMeta } from '../../../types'

export default {
  name: 'Kbd',
  description: 'A key chip for shortcuts – one key or a combo in one chip, ⌘ on a Mac and Ctrl elsewhere from a single mod key, spelled out for screen readers.',
  category: 'Text',
  tier: 'free',
  stage: { height: 480, padding: '40px 24px', phone: { height: 480, padding: '24px 12px' } },
} satisfies ComponentMeta
