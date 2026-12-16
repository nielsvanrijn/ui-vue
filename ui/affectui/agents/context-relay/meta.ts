import type { ComponentMeta } from '../../../types'

export default {
  name: 'Context Relay',
  description: 'An agent works through its task queue until its context window runs full, then hands the rest to a fresh instance with a short handoff note.',
  category: 'Agents',
  tier: 'pro',
  source: 'https://www.affectui.com/components/context-relay',
} satisfies ComponentMeta
