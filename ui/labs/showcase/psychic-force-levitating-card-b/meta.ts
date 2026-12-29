import type { ComponentMeta } from '../../../types'
import { PSYCHIC_SUPPORT } from '../../effects/psychic-force/support'

export default {
  name: 'Levitating card',
  description: 'A deploy dock: a release leaves its row as a small token spinning in a disc of dust, sockets pull it in like gravity, and the one it drops into presses it to a point of light that bursts.',
  category: 'Showcase',
  group: 'Psychic force',
  support: PSYCHIC_SUPPORT,
  stage: { height: 600, phone: { height: 580 } },
} satisfies ComponentMeta
