import type { ComponentMeta } from '../../../types'

export default {
  name: 'Decision Card',
  description: 'An agent\'s question in its own card above the chat composer – numbered options, tiles with previews, Approve / Decline and a row for your own words.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 620, tablet: { height: 600, padding: '16px 12px' }, phone: { height: 600, padding: '16px 12px' } },
} satisfies ComponentMeta
