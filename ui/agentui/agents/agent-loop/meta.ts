import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Loop',
  description: 'A run of agents working in steps – Plan, Build, QA, Review, Security – as a row of cards, with every time the run went back drawn as a counted arc underneath.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 600, padding: '45px 28px', tablet: { height: 0, padding: '45px 16px' }, phone: { height: 0 } },
} satisfies ComponentMeta
