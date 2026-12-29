import type { ComponentMeta } from '../../../types'

export default {
  name: 'Merge Queue',
  description: 'Branches waiting to land on main, merged one after the other – a live graph of every branch with its commits, drawn back into main as it merges.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 466, phone: { height: 0, padding: '39px 12px' } },
} satisfies ComponentMeta
