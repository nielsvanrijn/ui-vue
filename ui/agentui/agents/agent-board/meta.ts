import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Board',
  description: 'Every agent you run, the projects they work on and what comes out of it on one board – a line for who worked where, and sign-offs waiting for you in red.',
  category: 'Agents',
  tier: 'pro',
  stage: { padding: '56px 45px', tablet: { height: 0, padding: '32px 12px' }, phone: { height: 0, padding: '32px 12px' } },
} satisfies ComponentMeta
