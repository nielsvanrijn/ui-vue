import type { ComponentMeta } from '../../../types'

export default {
  name: 'Rewind Branches',
  description: 'An agent run with checkpoints, drawn like a git graph – rewind to one and the run forks into a new attempt while the old future stays as a gray dashed line.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 560, phone: { height: 0, padding: '40px 12px' } },
} satisfies ComponentMeta
