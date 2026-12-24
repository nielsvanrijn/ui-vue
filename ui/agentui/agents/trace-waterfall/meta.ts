import type { ComponentMeta } from '../../../types'

export default {
  name: 'Trace Waterfall',
  description: 'Where the time and money of an agent run go – every LLM call, tool call and sub-agent as a bar on a live timeline, with cost per step and the slowest call marked.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 800, tablet: { height: 0, padding: '45px 12px 12px' }, phone: { padding: '52px 12px 12px' } },
} satisfies ComponentMeta
