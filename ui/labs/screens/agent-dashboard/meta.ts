import type { ComponentMeta } from '../../../types'
import { FROST_SUPPORT } from '../../effects/frost/support'

export default {
  name: 'Agent dashboard',
  description: 'Operations for a fleet of AI agents: freeze a runaway agent under ice, resume it, approve what waits for you and roll out a release that sparks from agent to agent.',
  // Also covers the sparks, which only have a lighter version on a slow device
  support: FROST_SUPPORT,
  category: 'Screens',
  group: 'App screens',
} satisfies ComponentMeta
