import type { ComponentMeta } from '../../../types'
import { SAND_SUPPORT } from '../../effects/sand-dust/support'

export default {
  name: 'Mail client',
  description: 'A desktop mail client where archived mail crumbles to sand, deleted mail burns away, and an empty inbox becomes a raked sand garden.',
  category: 'Screens',
  group: 'App screens',
  support: SAND_SUPPORT,
} satisfies ComponentMeta
