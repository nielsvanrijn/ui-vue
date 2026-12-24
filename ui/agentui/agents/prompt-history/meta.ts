import type { ComponentMeta } from '../../../types'

export default {
  name: 'Prompt History',
  description: 'A chat\'s prompts on a rail like git – edit any of them and a new version branches out right there, while the one you left fades back but stays.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 560, tablet: { padding: '45px 12px' }, phone: { height: 560, padding: '52px 12px' } },
} satisfies ComponentMeta
