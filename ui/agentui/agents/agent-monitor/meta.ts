import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Monitor',
  description: 'One agent at work, as a card – its current step with a clock and the bill so far, the finished steps with each tool\'s logo, and the exact command when it needs your OK.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 600, padding: '110px 45px 45px', align: 'start', tablet: { padding: '110px 12px 45px' }, phone: { height: 600, padding: '110px 12px 52px' } },
} satisfies ComponentMeta
