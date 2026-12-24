import type { ComponentMeta } from '../../../types'

export default {
  name: 'Diff Timeline',
  description: 'What an agent changed in a pull request, edit by edit – lines added and removed as two lines laid over each other, a diff bar per file, and every edit\'s diff on hover.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 640, tablet: { height: 0, padding: '56px 12px 16px' }, phone: { padding: '56px 12px 16px' } },
} satisfies ComponentMeta
