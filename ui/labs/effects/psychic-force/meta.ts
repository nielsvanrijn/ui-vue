import type { ComponentMeta } from '../../../types'
import { PSYCHIC_SUPPORT } from './support'

export default {
  name: 'Psychic force',
  description: 'An invisible force around any element: dust hangs in ordered shells, lights up as a wave throws it back or tips into a spinning disc round the floating element, and a lens pulls light into one point and lets it burst. Light and dark and reduced motion.',
  category: 'Effects',
  support: PSYCHIC_SUPPORT,
  stage: { height: 560, phone: { height: 640 } },
} satisfies ComponentMeta
