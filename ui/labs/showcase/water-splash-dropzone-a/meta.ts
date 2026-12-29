import type { ComponentMeta } from '../../../types'
import { WATER_SUPPORT } from '../../effects/water-splash/support'

export default {
  name: 'Dropzone · A',
  description: 'A file dropzone with a pool in it: ripples follow the file you drag over, a dropped file falls into the water, splashes, bobs back up and floats until it is uploaded.',
  category: 'Showcase',
  group: 'Water splash',
  support: WATER_SUPPORT,
  stage: { align: 'start', height: 660, phone: { height: 640 } },
} satisfies ComponentMeta
