import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Flame Graph',
  description: 'A multi-agent run\'s call stack as a flame graph – the orchestrator on top, then subagents and their LLM and tool calls, every block as wide as it took.',
  category: 'Agents',
  tier: 'pro',
  source: 'https://www.affectui.com/components/agent-flame-graph',
} satisfies ComponentMeta
