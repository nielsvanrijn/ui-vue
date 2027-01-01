import type { ComponentMeta } from '../../../types'
import { MARBLED_SILK_SUPPORT } from './support'

export default {
  name: 'Marbled silk',
  description: 'A background of colours that flow through each other like marbled silk, with a sharp crease wherever two streams meet. Takes any list of colours.',
  category: 'Effects',
  support: MARBLED_SILK_SUPPORT,
  stage: { height: 820, phone: { height: 860 } },
} satisfies ComponentMeta
