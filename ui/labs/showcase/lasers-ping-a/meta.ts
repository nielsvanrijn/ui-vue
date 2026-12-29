import type { ComponentMeta } from '../../../types'
import { LASERS_SUPPORT } from '../../effects/lasers/support'

export default {
  name: 'Ping · A',
  description: 'A status board of glass tiles: ping one and its stopwatch runs until the answer strikes right where you pressed, in green, amber when it is slow or red when there is none.',
  category: 'Showcase',
  group: 'Lasers',
  support: LASERS_SUPPORT,
  stage: { height: 600, phone: { height: 720 } },
} satisfies ComponentMeta
