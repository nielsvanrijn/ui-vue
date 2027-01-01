import type { ComponentMeta } from '../../../types'

export default {
  name: 'Window range',
  description: 'A time window over a live area chart: drag its edges to resize, drag or flick it to pan with momentum, and the dates roll to their new values.',
  category: 'Inputs',
  tier: 'pro',
  stage: { height: 500, phone: { height: 540 } },
} satisfies ComponentMeta
