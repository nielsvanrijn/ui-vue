import type { ComponentMeta } from '../../../types'

export default {
  name: 'Source Map',
  description: 'What a model pulled out of a document, with a line from every typed field to the words it came from – and "Not in input" where it would otherwise have to guess.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 600, phone: { height: 600, padding: '64px 45px' } },
} satisfies ComponentMeta
