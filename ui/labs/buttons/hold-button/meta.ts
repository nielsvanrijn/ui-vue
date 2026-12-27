import type { ComponentMeta } from '../../../types'

export default {
  name: 'Hold button',
  description: 'Hold-to-confirm on UButton: a calm line that grows round the button (or a storm that builds up) while held, a quiet drain when let go early, and a big discharge on completion. Pointer and Space/Enter, announced, reduced motion.',
  category: 'Buttons',
  // Phones stack the buttons, with room for sparks round each
  stage: { phone: { height: 600 } },
} satisfies ComponentMeta
