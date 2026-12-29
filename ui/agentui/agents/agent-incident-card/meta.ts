import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Incident Card',
  description: 'An agent that started failing as a two-line card whose small error line grows into a chart – with what changed right before, the failed runs and a button to roll it back.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 545, align: 'start', padding: '53px 16px 45px', phone: { height: 560, padding: '52px 16px' } },
} satisfies ComponentMeta
