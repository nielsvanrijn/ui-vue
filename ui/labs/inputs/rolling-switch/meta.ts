import type { ComponentMeta } from '../../../types'
import { ROLLING_SWITCH_SUPPORT } from './support'

export default {
  name: 'Rolling switch',
  description: 'A switch of wood, stone and metal. The blocks rise in turn and carry the ball to the other side.',
  category: 'Inputs',
  support: ROLLING_SWITCH_SUPPORT,
  stage: { height: 680, phone: { height: 640 } },
} satisfies ComponentMeta
