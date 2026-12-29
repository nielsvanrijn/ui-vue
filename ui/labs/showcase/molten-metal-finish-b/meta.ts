import type { ComponentMeta } from '../../../types'
import { MOLTEN_METAL_SUPPORT } from '../../effects/molten-metal/support'

export default {
  name: 'Finish · B',
  description: 'A product page for a cabinet pull: the handle on the drawer is the metal itself, and choosing brass, nickel or copper turns it on the spot, while another size lets it flow from a knob into a bar. Try it on the colour of your own cabinet.',
  category: 'Showcase',
  group: 'Molten metal',
  support: MOLTEN_METAL_SUPPORT,
  stage: { height: 640, phone: { height: 820 } },
} satisfies ComponentMeta
