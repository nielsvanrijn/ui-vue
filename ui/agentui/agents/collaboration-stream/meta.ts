import type { ComponentMeta } from '../../../types'

export default {
  name: 'Collaboration Stream',
  description: 'What agents actually say to each other – a quiet chat showing who each message is from and for, handoffs and questions for you tagged, files as chips and a composer with @.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 764, padding: '64px 45px', tablet: { height: 0, padding: '64px 12px 24px' }, phone: { padding: '64px 12px 24px' } },
} satisfies ComponentMeta
