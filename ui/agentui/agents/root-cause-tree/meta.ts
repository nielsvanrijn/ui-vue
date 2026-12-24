import type { ComponentMeta } from '../../../types'

export default {
  name: 'Root Cause Tree',
  description: 'How an agent finds out why a run failed, as a fault tree – it checks one hypothesis after another, rules some out, confirms the cause, and the way up to the failure lights up.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 800, tablet: { height: 0, padding: '45px 12px' }, phone: { padding: '52px 12px' } },
} satisfies ComponentMeta
