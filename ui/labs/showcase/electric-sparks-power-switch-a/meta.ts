import type { ComponentMeta } from '../../../types'
import { SPARKS_SUPPORT } from '../../effects/electric-sparks/support'

export default {
  name: 'Power switch · A',
  description: 'A connect-integration card: flip the switch and two plugs hang crackling until the service answers, then snap together and send the current to both ends.',
  category: 'Showcase',
  group: 'Electric sparks',
  support: SPARKS_SUPPORT,
  stage: { height: 520, phone: { height: 480 } },
} satisfies ComponentMeta
