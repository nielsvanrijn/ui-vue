import type { ComponentMeta } from '../../../types'

export default {
  name: 'Context Relay',
  description: 'An agent works through its task queue until its context window runs full, then hands the rest to a fresh instance with a short handoff note.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 640, tablet: { padding: '56px 12px 16px' }, phone: { height: 640, padding: '56px 12px 16px' } },
} satisfies ComponentMeta
