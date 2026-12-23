import type { ComponentMeta } from '../../../types'

export default {
  name: 'Root Cause Tree',
  description: 'How an agent finds out why a run failed, as a fault tree – it checks one hypothesis after another, rules some out, confirms the cause, and the way up to the failure lights up.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 800 },
} satisfies ComponentMeta
