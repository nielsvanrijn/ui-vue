import type { ComponentMeta } from '../../../types'
import { ROLLING_ARCH_SUPPORT } from './support'

export default {
  name: 'Rolling arch',
  description: 'A ball of two halves rolls over an arch of glass, wood or slate. With every round both change material.',
  category: 'Effects',
  support: ROLLING_ARCH_SUPPORT,
  stage: { height: 760, phone: { height: 560 } },
} satisfies ComponentMeta
