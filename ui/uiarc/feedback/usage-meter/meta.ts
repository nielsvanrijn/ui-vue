import type { ComponentMeta } from '../../../types'

export default {
  name: 'Usage meter',
  description: 'A bar that shows what fills a fixed allowance and how close it is to the limit. Past the limit the overage is hatched.',
  category: 'Feedback',
  tier: 'free',
  stage: { height: 520, phone: { height: 520 } },
} satisfies ComponentMeta
