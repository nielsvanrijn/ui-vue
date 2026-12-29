import type { ComponentMeta } from '../../../types'
import { MOLTEN_METAL_SUPPORT } from './support'

export default {
  name: 'Molten metal',
  description: 'A button that is a bead of liquid metal: its reflections drift, a press sinks in and sends a ring to the edge and back.',
  category: 'Effects',
  support: MOLTEN_METAL_SUPPORT,
  stage: { height: 720, phone: { height: 800 } },
} satisfies ComponentMeta
