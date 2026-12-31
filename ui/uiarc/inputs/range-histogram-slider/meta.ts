import type { ComponentMeta } from '../../../types'

export default {
  name: 'Range histogram slider',
  description: 'A two-thumb range over a histogram of the data. Bars inside the range light up, and the thumbs settle on bar edges.',
  category: 'Inputs',
  tier: 'free',
  stage: { height: 520, phone: { height: 480 } },
} satisfies ComponentMeta
