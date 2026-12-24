import type { ComponentMeta } from '../../../types'

export default {
  name: 'Decision Pipeline',
  description: 'One request through a chain of small, typed model calls – extract, check, infer, route – with each value travelling on the line to the next and what the run cost.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 600, padding: '56px 45px', phone: { height: 600 } },
} satisfies ComponentMeta
