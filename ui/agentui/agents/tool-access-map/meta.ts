import type { ComponentMeta } from '../../../types'

export default {
  name: 'Tool Access Map',
  description: 'An agent in the middle with every tool it can reach around it – which ones it used, which failed and which it calls right now; open a tool for its calls and replay one.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 560, tablet: { padding: '45px 12px' }, phone: { height: 560, padding: '52px 12px' } },
} satisfies ComponentMeta
