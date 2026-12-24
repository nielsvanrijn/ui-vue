import type { ComponentMeta } from '../../../types'

export default {
  name: 'Review Center',
  description: 'A focused workspace for what your agents want to do – the queue sorted by risk, one item at a time with the shaky spans marked, and Approve, Edit, Reject and Skip on single keys.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 670, tablet: { height: 0, padding: '45px 12px 12px' }, phone: { padding: '52px 12px 12px' } },
} satisfies ComponentMeta
