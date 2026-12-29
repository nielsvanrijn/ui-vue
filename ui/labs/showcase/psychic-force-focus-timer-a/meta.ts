import type { ComponentMeta } from '../../../types'
import { PSYCHIC_SUPPORT } from '../../effects/psychic-force/support'

export default {
  name: 'Focus timer · A',
  description: 'A deep-work dial: turn the ring to set the time, start and all light is drawn into the centre and bursts, then an aura builds round the dial for as long as you keep going, until it lifts off when time is up.',
  category: 'Showcase',
  group: 'Psychic force',
  support: PSYCHIC_SUPPORT,
  stage: { height: 600, phone: { height: 580 } },
} satisfies ComponentMeta
