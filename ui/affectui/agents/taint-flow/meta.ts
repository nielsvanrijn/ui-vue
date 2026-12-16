import type { ComponentMeta } from '../../../types'

export default {
  name: 'Taint Flow',
  description: 'How a prompt injection spreads through an agent run – a sequence diagram where everything touched by untrusted content turns red until a guardrail stops it.',
  category: 'Agents',
  tier: 'pro',
  source: 'https://www.affectui.com/components/taint-flow',
} satisfies ComponentMeta
