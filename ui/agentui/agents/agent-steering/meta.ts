import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Steering',
  description: 'Steer an agent while it works – queue a note for the next step and watch it glide into the plan when the agent picks it up, or interrupt right away.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 600, tablet: { height: 0, padding: '45px 12px' }, phone: { padding: '52px 12px' } },
} satisfies ComponentMeta
