import type { ComponentMeta } from '../../../types'

export default {
  name: 'Context Map',
  description: 'What fills an agent\'s context window, as a living treemap – system prompt, tools, memory, files and chat as tiles that glide as it grows, and compaction squeezing old turns.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 500, tablet: { height: 0, padding: '45px 12px 12px' }, phone: { padding: '52px 12px 12px' } },
} satisfies ComponentMeta
