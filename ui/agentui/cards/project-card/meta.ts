import type { ComponentMeta } from '../../../types'

export default {
  name: 'Project Card',
  description: 'A two-line project summary that quietly unfolds on hover – a progress ring with one segment per subtask, a people filter and a status picker, all linked by hover.',
  category: 'Cards',
  tier: 'pro',
  stage: { height: 480, tablet: { height: 0, padding: '120px 16px 24px' }, phone: { padding: '120px 16px 24px' } },
} satisfies ComponentMeta
