import type { ComponentMeta } from '../../../types'

export default {
  name: 'Petri Net',
  description: 'Agents working in parallel and waiting on each other, as a Petri net – tokens in places, steps that fire only when every input is ready, a person\'s step waiting for approval.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 640, tablet: { height: 0 } },
} satisfies ComponentMeta
