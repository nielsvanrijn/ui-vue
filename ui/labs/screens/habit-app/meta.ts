import type { ComponentMeta } from '../../../types'
import { PETALS_SUPPORT } from '../../effects/petals/support'

export default {
  name: 'Habit app',
  description: 'A habit tracker on two phones that share one day: a drink splashes into the glass, a logged run keeps its streak burning, and the last habit of the day brings the sheet into bloom.',
  // Also covers the fire, which only has a lighter version on a slow device
  support: PETALS_SUPPORT,
  category: 'Screens',
  group: 'App screens',
} satisfies ComponentMeta
