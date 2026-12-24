import type { ComponentMeta } from '../../../types'

export default {
  name: 'Taint Flow',
  description: 'How a prompt injection spreads through an agent run – a sequence diagram where everything touched by untrusted content turns red until a guardrail stops it.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 700, padding: '56px 32px 200px', align: 'start', phone: { height: 0, padding: '40px 12px 180px' } },
} satisfies ComponentMeta
