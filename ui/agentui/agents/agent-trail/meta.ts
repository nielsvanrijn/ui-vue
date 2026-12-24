import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Trail',
  description: 'The steps an agent works through, as one quiet trail – done steps with their time, the current one branching into live sub-steps, approvals waiting with a dashed ring.',
  category: 'Agents',
  tier: 'pro',
  stage: { tablet: { padding: '45px 12px' }, phone: { height: 520, padding: '52px 12px' } },
} satisfies ComponentMeta
