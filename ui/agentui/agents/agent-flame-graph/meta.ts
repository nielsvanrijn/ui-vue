import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Flame Graph',
  description: 'A multi-agent run\'s call stack as a flame graph – the orchestrator on top, then subagents and their LLM and tool calls, every block as wide as it took.',
  category: 'Agents',
  tier: 'pro',
  stage: { tablet: { height: 0, padding: '45px 12px 12px' }, phone: { height: 0, padding: '52px 12px 12px' } },
} satisfies ComponentMeta
