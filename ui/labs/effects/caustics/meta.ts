import type { ComponentMeta } from '../../../types'
import { CAUSTICS_SUPPORT } from './support'

export default {
  name: 'Caustics',
  description: 'The element lies under shallow, moving water: sunlight plays over it as a soft net of bright lines, and a click sends a ring through the water that bends the light as it passes.',
  category: 'Effects',
  support: CAUSTICS_SUPPORT,
  stage: { height: 720, phone: { height: 800 } },
} satisfies ComponentMeta
