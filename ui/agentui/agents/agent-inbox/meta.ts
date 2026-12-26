import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Inbox',
  description: 'All your background agent tasks in one calm list – live status tags, filter tabs, and rows that unfold to the last steps with Approve, Reject, Retry or Open.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 720, padding: '56px 88px', align: 'start', clip: true, tablet: { height: 900, padding: '120px 16px 24px' }, phone: { height: 900, padding: '120px 16px 24px' } },
} satisfies ComponentMeta
