import type { ComponentMeta } from '../../../types'
import { SAND_SUPPORT } from './support'

export default {
  name: 'Sand and dust',
  description: 'The element is ground into tens of thousands of grains of its own colours and a small wind simulation carries them off in eddies; undo brings every grain back to its place. With dust puffs and a trickle that piles up in the breeze.',
  category: 'Effects',
  support: SAND_SUPPORT,
  stage: { height: 560, phone: { height: 780 } },
} satisfies ComponentMeta
