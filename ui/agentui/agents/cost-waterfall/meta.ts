import type { ComponentMeta } from '../../../types'

export default {
  name: 'Cost Waterfall',
  description: 'Where the money and tokens of an agent run go – every LLM call, tool call and sub-agent as a waterfall step, the most expensive marked, with a switch between cost and tokens.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 720 },
} satisfies ComponentMeta
