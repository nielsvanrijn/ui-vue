import type { ComponentMeta } from '../../../types'
import { SAND_SUPPORT } from '../../effects/sand-dust/support'

export default {
  name: 'Sand inbox · B',
  description: 'A stack of notifications to swipe away: the front card crumbles where you let go while the next one shows through, and each undo rebuilds one card from its sand.',
  category: 'Showcase',
  group: 'Sand and dust',
  support: SAND_SUPPORT,
  stage: { height: 560, phone: { height: 560 } },
} satisfies ComponentMeta
