import type { ComponentMeta } from '../../../types'

export default {
  name: 'Rate Limit Planner',
  description: 'Plan when your agents run so they stay under the API\'s rate limit – the day\'s load as a line chart, one row per run to drag; Spread out lowers the peak, overflow hatched red.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 640 },
} satisfies ComponentMeta
