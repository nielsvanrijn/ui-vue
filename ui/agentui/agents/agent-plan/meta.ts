import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Plan',
  description: 'An agent\'s step-by-step plan to review before it runs – rename, drag to reorder, remove or add steps, then watch each one run with live timers and retry from a failed step.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 620, tablet: { height: 0, padding: '45px 12px' }, phone: { padding: '52px 12px' } },
} satisfies ComponentMeta
