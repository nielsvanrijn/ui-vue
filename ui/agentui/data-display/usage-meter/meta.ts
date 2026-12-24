import type { ComponentMeta } from '../../../types'

export default {
  name: 'Usage Meter',
  description: 'Plan usage and AI credits – a stacked credits meter by category, daily sparkline, limits and a button that speaks up near the limit.',
  category: 'Data display',
  tier: 'pro',
  stage: { height: 580, tablet: { height: 0, padding: '120px 16px 16px' } },
} satisfies ComponentMeta
