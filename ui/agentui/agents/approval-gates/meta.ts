import type { ComponentMeta } from '../../../types'

export default {
  name: 'Approval Gates',
  description: 'The approval requests of an agent run as a stack of cards – the one to decide now on top with the diff or arguments, approve, reject or change it, then the next rises.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 720, padding: '45px 45px 32px', tablet: { height: 0, padding: '45px 12px 12px' }, phone: { height: 0, padding: '52px 12px 12px' } },
} satisfies ComponentMeta
