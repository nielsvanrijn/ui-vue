import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Health Card',
  description: 'How reliably your agents run, as a two-line card with one strip of bars that splits into a strip per agent – with success rate, response time and what went wrong when.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 460, align: 'start', padding: '53px 16px 45px', phone: { height: 420, padding: '52px 16px' } },
} satisfies ComponentMeta
