import type { ComponentMeta } from '../../../types'
import { STARLIGHT_SUPPORT } from '../../effects/starlight/support'

export default {
  name: 'Constellation checklist · A',
  description: 'An onboarding checklist under its own night sky: every item you tick sends a light up to its star, finished neighbours connect, and the last one draws a real constellation and earns a wish.',
  category: 'Showcase',
  group: 'Starlight',
  support: STARLIGHT_SUPPORT,
  stage: { height: 680, phone: { height: 660 } },
} satisfies ComponentMeta
