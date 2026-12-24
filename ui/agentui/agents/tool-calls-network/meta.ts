import type { ComponentMeta } from '../../../types'

export default {
  name: 'Tool Calls Network',
  description: 'Every LLM and tool call of an agent run as rows, like the Network tab of DevTools – a waterfall per call, filters, sorting, and each call\'s request, response and retries as JSON.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 640, tablet: { padding: '45px 12px 12px' }, phone: { height: 0, padding: '52px 12px 12px' } },
} satisfies ComponentMeta
