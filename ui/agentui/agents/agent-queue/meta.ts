import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Queue',
  description: 'The work waiting for your agents, and how fast it moves – jobs glide into worker slots and land in Done or Failed, while a depth chart shows the backlog build up and drain.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 700, tablet: { height: 0, padding: '45px 12px 12px' }, phone: { padding: '52px 12px 12px' } },
} satisfies ComponentMeta
