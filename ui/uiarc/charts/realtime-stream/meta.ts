import type { ComponentMeta } from '../../../types'

export default {
  name: 'Realtime stream',
  description: 'A live line that scrolls smoothly as readings arrive, holds still on hover to read, and pops a marker on every anomaly.',
  category: 'Charts',
  tier: 'pro',
  stage: { height: 520, phone: { height: 480 } },
} satisfies ComponentMeta
