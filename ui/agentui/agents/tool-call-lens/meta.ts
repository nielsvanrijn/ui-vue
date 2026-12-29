import type { ComponentMeta } from '../../../types'

export default {
  name: 'Tool Call Lens',
  description: 'Every tool call an agent made as a bar over time and latency – mark a window to see its p95, results and calls, and the agent explains what happened.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 622, padding: '56px 45px 47px', phone: { height: 0, padding: '39px 12px' } },
} satisfies ComponentMeta
