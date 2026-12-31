import type { ComponentMeta } from '../../../types'

export default {
  name: 'Avatar upload',
  description: 'Click or drop a photo on the avatar to crop it in place with drag, pinch and zoom. It uploads through a progress ring, with clear errors and retry.',
  category: 'Inputs',
  tier: 'pro',
  stage: { height: 520, phone: { height: 480 } },
} satisfies ComponentMeta
