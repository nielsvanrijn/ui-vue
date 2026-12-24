import type { ComponentMeta } from '../../../types'

export default {
  name: 'Delegate Board',
  description: 'Hand work to your agents by dragging it onto them – each agent previews its new “busy until” time, or switch to Auto and every new task goes to whoever is free first.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 720, tablet: { height: 0, padding: '110px 12px 16px' } },
} satisfies ComponentMeta
