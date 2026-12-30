import type { ComponentMeta } from '../../../types'
import { ORBS_SUPPORT } from './support'

export default {
  name: 'Thinking orbs',
  description: 'Small dotted orbs that show what an agent is doing. Nine states, each tuned for avatar and inline text size, in light and dark.',
  category: 'Agents',
  tier: 'free',
  support: ORBS_SUPPORT,
  stage: { height: 660, phone: { height: 900 } },
} satisfies ComponentMeta
