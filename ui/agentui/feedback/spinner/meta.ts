import type { ComponentMeta } from '../../../types'

export default {
  name: 'Spinner',
  description: 'A small turning arc for work that runs right now – a faint ring in the text color, any size, announced only when it has a label.',
  category: 'Feedback',
  tier: 'free',
  stage: { height: 480, padding: '40px 24px', phone: { height: 480, padding: '96px 12px 24px' } },
} satisfies ComponentMeta
