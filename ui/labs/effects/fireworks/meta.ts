import type { ComponentMeta } from '../../../types'
import { FIREWORKS_SUPPORT } from './support'

export default {
  name: 'Fireworks',
  description: 'A canvas rocket that rises from the press point and bursts into glittering stars above any element, a quick pop for small confirmations and a staggered celebration in theme colours. Light and dark and reduced motion.',
  category: 'Effects',
  support: FIREWORKS_SUPPORT,
  // Room above each control for the bursts
  stage: { height: 640, tablet: { height: 640 }, phone: { height: 640 } },
} satisfies ComponentMeta
