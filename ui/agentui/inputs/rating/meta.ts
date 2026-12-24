import type { ComponentMeta } from '../../../types'

export default {
  name: 'Rating',
  description: 'Stars or thumbs up and down for an AI answer – hover previews, a press sets it and a second press clears it, arrows in one tab stop, read-only with halves ("4.5 out of 5").',
  category: 'Inputs',
  tier: 'free',
  stage: { height: 480, padding: '40px 24px', phone: { height: 480 } },
} satisfies ComponentMeta
