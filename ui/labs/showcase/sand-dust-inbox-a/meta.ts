import type { ComponentMeta } from '../../../types'
import { SAND_SUPPORT } from '../../effects/sand-dust/support'

export default {
  name: 'Sand inbox · A',
  description: 'A notification panel where cleared items crumble to sand from the press and blow off; clear all runs down the list, and undo brings every grain back.',
  category: 'Showcase',
  group: 'Sand and dust',
  support: SAND_SUPPORT,
  stage: { height: 640, phone: { height: 640 } },
} satisfies ComponentMeta
