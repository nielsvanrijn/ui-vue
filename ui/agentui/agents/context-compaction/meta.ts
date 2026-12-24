import type { ComponentMeta } from '../../../types'

export default {
  name: 'Context Compaction',
  description: 'An agent\'s context window filling up and being compacted – a bar of slices as wide as their tokens, folding into one summary row, or by hand with Compact now.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 640, tablet: { height: 0, padding: '45px 12px 12px' }, phone: { padding: '52px 12px 12px' } },
} satisfies ComponentMeta
