import type { ComponentMeta } from '../../../types'

export default {
  name: 'Running Now',
  description: 'A live status of background agent tasks for a header or sidebar – one quiet pill that opens into the tasks with their steps, Pause and Resume, and Open on the ones waiting for you.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 560, tablet: { height: 0 } },
} satisfies ComponentMeta
