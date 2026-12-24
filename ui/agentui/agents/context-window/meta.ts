import type { ComponentMeta } from '../../../types'

export default {
  name: 'Context Window',
  description: 'What fills the model\'s context, as a field of cells – hover a part to light it up, remove files, and compact the conversation while its cells shimmer and clear.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 560, tablet: { height: 0, padding: '120px 16px 24px' }, phone: { padding: '120px 16px 24px' } },
} satisfies ComponentMeta
