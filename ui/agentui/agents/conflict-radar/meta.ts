import type { ComponentMeta } from '../../../types'

export default {
  name: 'Conflict Radar',
  description: 'Agents on their own branches at once, and where they collide – a row per file, a column per agent, each one\'s way in a sentence to pick from, and Merge once all are settled.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 600, tablet: { height: 0, padding: '45px 12px' }, phone: { padding: '52px 12px' } },
} satisfies ComponentMeta
