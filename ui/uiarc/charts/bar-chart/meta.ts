import type { ComponentMeta } from '../../../types'

export default {
  name: 'Bar chart',
  description: 'One measure across days with its average: scrub any bar for its value, and another range morphs the bars, the scale and the average line.',
  category: 'Charts',
  tier: 'free',
  stage: { height: 490, phone: { height: 500 } },
} satisfies ComponentMeta
