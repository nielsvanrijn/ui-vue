import type { ComponentMeta } from '../../../types'
import { SPARKS_SUPPORT } from '../../effects/electric-sparks/support'

export default {
  name: 'Power switch · B',
  description: 'A circuit breaker for a service: the lever arcs as it lands, spits sparks when the load runs hot and trips itself at the limit.',
  category: 'Showcase',
  group: 'Electric sparks',
  support: SPARKS_SUPPORT,
  stage: { height: 540, phone: { height: 500 } },
} satisfies ComponentMeta
