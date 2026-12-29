import type { ComponentMeta } from '../../../types'
import { LIQUID_POOL_SUPPORT } from '../../effects/liquid-pool/support'

export default {
  name: 'Savings · A',
  description: 'A savings goal that is a tank: a deposit is held as liquid gold in the button until the bank confirms, runs up into the tank and covers the flights, then the apartment, until the goal fills the whole card.',
  category: 'Showcase',
  group: 'Liquid pool',
  support: LIQUID_POOL_SUPPORT,
  stage: { height: 700, phone: { height: 680 } },
} satisfies ComponentMeta
