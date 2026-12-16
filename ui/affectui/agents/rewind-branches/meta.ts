import type { ComponentMeta } from '../../../types'

export default {
  name: 'Rewind Branches',
  description: 'An agent run with checkpoints, drawn like a git graph – rewind to one and the run forks into a new attempt while the old future stays as a gray dashed line.',
  category: 'Agents',
  tier: 'pro',
  source: 'https://www.affectui.com/components/rewind-branches',
} satisfies ComponentMeta
