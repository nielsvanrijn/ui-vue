import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Checkpoints',
  description: 'An agent\'s run as a line of checkpoints, like git for agents – rewind to any of them and a new attempt branches out of it, while the one it left fades back but stays.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 560, tablet: { padding: '45px 12px' }, phone: { height: 560, padding: '52px 12px' } },
} satisfies ComponentMeta
