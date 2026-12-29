import type { ComponentMeta } from '../../../types'
import { PETALS_SUPPORT } from '../../effects/petals/support'

export default {
  name: 'Newsletter · A',
  description: 'A one-line sign-up that turns into its own confirmation: cherry blossom opens round the field, a gust clears it, and a few petals come to rest on top.',
  support: PETALS_SUPPORT,
  category: 'Showcase',
  group: 'Bloom and petals',
  stage: { height: 520, phone: { height: 540 } },
} satisfies ComponentMeta
