import type { ComponentMeta } from '../../../types'

export default {
  name: 'Case Model',
  description: 'An open case worked by agents and people as a CMMN case plan – stages, tasks that start once their entry criterion holds, optional tasks someone has to plan, milestones.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 640, tablet: { height: 0, padding: '45px 12px 12px' }, phone: { padding: '52px 12px 12px' } },
} satisfies ComponentMeta
