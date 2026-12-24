import type { ComponentMeta } from '../../../types'

export default {
  name: 'Cover Flow',
  description: 'Browse covers in 3D: the front cover faces you, the rest turn away on both sides above a soft reflection. Drag, flick, scrub or use the arrow keys.',
  category: 'Illustrations',
  group: 'Card illustrations',
  tier: 'free',
  stage: { height: 580, padding: '45px 0', clip: true, tablet: { height: 520 }, phone: { height: 520, padding: '52px 0px' } },
} satisfies ComponentMeta
