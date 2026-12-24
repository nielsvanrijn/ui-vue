import type { ComponentMeta } from '../../../types'

export default {
  name: 'Experiment Card',
  description: 'An A/B test in two lines that quietly unfolds on hover – variants linked to a tiny chart, a metric switch with rolling numbers, and a winner you pick with a click.',
  category: 'Data display',
  tier: 'pro',
  stage: { height: 500, tablet: { height: 0, padding: '120px 16px 24px' }, phone: { padding: '120px 16px 24px' } },
} satisfies ComponentMeta
