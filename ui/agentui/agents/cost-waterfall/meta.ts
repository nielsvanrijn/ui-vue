import type { ComponentMeta } from '../../../types'

export default {
  name: 'Cost Waterfall',
  description: 'Where the money and tokens of an agent run go – every LLM call, tool call and sub-agent as a waterfall step, the most expensive marked, with a switch between cost and tokens.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 720, tablet: { height: 0, padding: '45px 12px 12px' }, phone: { padding: '52px 12px 12px' } },
} satisfies ComponentMeta
