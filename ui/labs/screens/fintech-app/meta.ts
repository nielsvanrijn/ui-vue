import type { ComponentMeta } from '../../../types'
import { FIREWORKS_SUPPORT } from '../../effects/fireworks/support'

export default {
  name: 'Fintech app',
  description: 'A payments app in a phone: pay a friend’s request with a slide and the sky fills with fireworks, or finish a shared savings goal and a star lands on it as dust.',
  category: 'Screens',
  group: 'App screens',
  support: FIREWORKS_SUPPORT,
} satisfies ComponentMeta
