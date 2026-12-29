import type { ComponentMeta } from '../../../types'

export default {
  name: 'Multi-Agent Run',
  description: 'Several lead agents working on one goal at once, each with its own subagents on a line below it, in a list of fixed height that follows the newest work.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 562, tablet: { height: 531, padding: '40px 12px' }, phone: { height: 531, padding: '40px 12px' } },
} satisfies ComponentMeta
