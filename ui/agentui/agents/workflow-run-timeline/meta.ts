import type { ComponentMeta } from '../../../types'

export default {
  name: 'Workflow Run Timeline',
  description: 'The runs of an automation on a time axis – each run a track with its phases as colored segments, a now line, and the approvals still waiting on a person.',
  category: 'Agents',
  tier: 'pro',
  stage: { tablet: { padding: '45px 12px 12px' }, phone: { padding: '52px 12px 12px' } },
} satisfies ComponentMeta
