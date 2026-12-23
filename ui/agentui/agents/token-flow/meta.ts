import type { ComponentMeta } from '../../../types'

export default {
  name: 'Token Flow',
  description: 'Where an agent\'s tokens and cost go, as a Sankey diagram of cards – system prompt, tool results and memory flow into the models and on into answered, retried or cancelled.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 620 },
} satisfies ComponentMeta
