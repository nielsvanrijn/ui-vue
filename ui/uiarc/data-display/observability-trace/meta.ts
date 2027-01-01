import type { ComponentMeta } from '../../../types'

export default {
  name: 'Observability trace',
  description: 'A distributed trace builds itself span by span as a playhead passes, while a small map lights up the services. The slow span and the failed one stand out at the end.',
  category: 'Data display',
  tier: 'pro',
  stage: { height: 520, phone: { height: 740 } },
} satisfies ComponentMeta
