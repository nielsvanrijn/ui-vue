import type { ComponentMeta } from '../../../types'
import { WATER_SUPPORT } from './support'

export default {
  name: 'Water splash',
  description: 'The outline of any element becomes a water surface: a line of light that heaves, sends waves round the element, throws off glowing drops and ripples again where they fall back. Splash, drip, ripple and rain; theme colours, light and dark and reduced motion.',
  category: 'Effects',
  support: WATER_SUPPORT,
  // Phones stack the controls, with room for drops round each
  stage: { phone: { height: 600 } },
} satisfies ComponentMeta
