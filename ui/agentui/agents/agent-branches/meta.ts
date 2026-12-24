import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Branches',
  description: 'One agent run that forks into sub-agents and joins back, drawn like a git graph – lanes curve out in their own colour, work runs in parallel, the lead waits at the join.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 560, padding: '56px 45px', phone: { height: 560, padding: '56px 45px' } },
} satisfies ComponentMeta
