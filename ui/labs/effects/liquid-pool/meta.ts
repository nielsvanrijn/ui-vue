import type { ComponentMeta } from '../../../types'
import { LIQUID_POOL_SUPPORT } from './support'

export default {
  name: 'Liquid pool',
  description: 'Liquid metal that wells up where you press, runs together with other puddles until it fills the control, and drains away again; or a pool with a level that sloshes.',
  category: 'Effects',
  support: LIQUID_POOL_SUPPORT,
  stage: { height: 760, phone: { height: 860 } },
} satisfies ComponentMeta
