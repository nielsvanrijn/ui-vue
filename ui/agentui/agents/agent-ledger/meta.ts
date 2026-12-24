import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Ledger',
  description: 'Everything an agent changed in your systems, each change with an undo – pointing at Undo shows what builds on it and what can\'t be taken back.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 660, tablet: { height: 0, padding: '45px 12px' }, phone: { padding: '52px 12px' } },
} satisfies ComponentMeta
