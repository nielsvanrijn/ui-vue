import type { ComponentMeta } from '../../../types'

export default {
  name: 'Scheduled Runs',
  description: 'Agent tasks sorted into a week of sessions – each session has a usage limit, small tasks fill the gaps and big ones are split across sessions.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 640, tablet: { height: 0, padding: '16px 12px' }, phone: { padding: '16px 12px' } },
} satisfies ComponentMeta
