import type { ComponentMeta } from '../../../types'
import { PETALS_SUPPORT } from '../../effects/petals/support'

export default {
  name: 'Newsletter · B',
  description: 'A sign-up card where the rose stands for the subscription: it climbs round the welcome and stays, and unsubscribing lets a gust take it apart.',
  support: PETALS_SUPPORT,
  category: 'Showcase',
  group: 'Bloom and petals',
  stage: { height: 660, phone: { height: 640 } },
} satisfies ComponentMeta
