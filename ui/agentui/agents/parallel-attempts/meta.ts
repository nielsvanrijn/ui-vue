import type { ComponentMeta } from '../../../types'

export default {
  name: 'Parallel Attempts',
  description: 'An agent tries the same task several ways at once and the best one wins – every attempt races as a row with its model and live bar, gets a score, and the best is picked.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 420, tablet: { height: 0, padding: '45px 12px 12px' }, phone: { padding: '52px 12px 12px' } },
} satisfies ComponentMeta
