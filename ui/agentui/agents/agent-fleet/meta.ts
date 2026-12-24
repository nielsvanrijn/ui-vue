import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Fleet',
  description: 'Several agents side by side – each card sums up its sub-agents, and a click opens its tree to the right while the last one folds back into its card.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 680, tablet: { height: 0, padding: '45px 12px' }, phone: { padding: '52px 12px' } },
} satisfies ComponentMeta
