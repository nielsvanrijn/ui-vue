import type { ComponentMeta } from '../../../types'

export default {
  name: 'Cited Answer',
  description: 'An AI answer wired to its sources – point at a citation to light up its sentence and source, click to unfold the quoted passage with the matching words marked.',
  category: 'Chat',
  tier: 'pro',
  stage: { height: 740, tablet: { height: 0, padding: '120px 16px 24px' }, phone: { padding: '120px 16px 24px' } },
} satisfies ComponentMeta
