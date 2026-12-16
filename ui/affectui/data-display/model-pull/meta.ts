import type { ComponentMeta } from '../../../types'

export default {
  name: 'Model Pull',
  description: 'A local model downloading like ollama pull, only calmer – each layer fills its own bar with speed and time left, then the digests are checked and it loads until Ready.',
  category: 'Data display',
  tier: 'pro',
  source: 'https://www.affectui.com/components/model-pull',
} satisfies ComponentMeta
