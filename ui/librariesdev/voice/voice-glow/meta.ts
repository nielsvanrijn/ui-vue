import type { ComponentMeta } from '../../../types'
import { GLOW_SUPPORT } from './support'

export default {
  name: 'Voice glow',
  description: 'A colourful glow along the bottom of a chat input, a recording pill or a phone screen that rises and blooms with a voice.',
  category: 'Voice',
  tier: 'free',
  support: GLOW_SUPPORT,
  stage: { height: 720, phone: { height: 780 } },
} satisfies ComponentMeta
