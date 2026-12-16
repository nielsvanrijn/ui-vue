import type { ComponentMeta } from '../../../types'

export default {
  name: 'Fallback Chain',
  description: 'One request finding a model that answers, as a flow diagram – it branches to each model in fallback order, failed branches break red, the one that answers runs on to the response.',
  category: 'Agents',
  tier: 'pro',
  source: 'https://www.affectui.com/components/fallback-chain',
} satisfies ComponentMeta
