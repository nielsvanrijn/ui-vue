import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Roadmap',
  description: 'What your agents work on over the coming weeks and months, as lanes on a calendar – progress in each bar and how much later work will land than planned.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 600, padding: '56px 45px 96px', phone: { height: 600, padding: '40px 12px 96px' } },
} satisfies ComponentMeta
