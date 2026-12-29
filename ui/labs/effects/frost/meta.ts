import type { ComponentMeta } from '../../../types'
import { FROST_SUPPORT } from './support'

export default {
  name: 'Frost',
  description: 'Clear ice: a thick glossy block with trapped air and icicles closes round the element and reflects the room; it splits into solid chunks that tumble in 3D, or drips away off its own icicles.',
  category: 'Effects',
  support: FROST_SUPPORT,
  stage: { height: 560, phone: { height: 620 } },
} satisfies ComponentMeta
