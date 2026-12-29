import type { ComponentMeta } from '../../../types'
import { WATER_SUPPORT } from '../../effects/water-splash/support'

export default {
  name: 'Dropzone · B',
  description: 'A photo uploader in tiles: each photo fills with water as it uploads, spills over the brim when it is done and drains to show the picture.',
  category: 'Showcase',
  group: 'Water splash',
  support: WATER_SUPPORT,
  stage: { height: 600, phone: { height: 620 } },
} satisfies ComponentMeta
