import type { ComponentMeta } from '../../../types'

export default {
  name: 'Pay button · A',
  description: 'A checkout button that folds into a spinner while the payment runs, draws its tick with a pop and opens again as the launch pad for a full show. Takes a promise or v-model:status, with a declined state.',
  category: 'Showcase',
  group: 'Fireworks',
  stage: { height: 620, phone: { height: 600 } },
} satisfies ComponentMeta
