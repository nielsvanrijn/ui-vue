import type { ComponentMeta } from '../../../types'
import { FROST_SUPPORT } from '../../effects/frost/support'

export default {
  name: 'Cooldown button',
  description: 'A “Resend code” button that freezes shut where you press it, counts down inside the ice and bursts out the moment it can be used again. Knock on it early and it only shivers.',
  category: 'Showcase',
  group: 'Frost',
  support: FROST_SUPPORT,
  stage: { height: 520, phone: { height: 520 } },
} satisfies ComponentMeta
