import type { ComponentMeta } from '../../../types'

export default {
  name: 'Tool Call Card',
  description: 'An agent\'s tool call in one line – live timer, status and summary, folds open to highlighted arguments and result with copy, retry on errors and a group that sums them up.',
  category: 'Agents',
  tier: 'free',
  stage: { height: 580, tablet: { height: 0, padding: '45px 16px' } },
} satisfies ComponentMeta
