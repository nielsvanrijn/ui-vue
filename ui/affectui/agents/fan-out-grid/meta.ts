import type { ComponentMeta } from '../../../types'

export default {
  name: 'Fan-out Grid',
  description: 'One agent hands a big job to many workers – every task a cell on a live grid that fills in as they get through it, with retries, failures, cost and the time left.',
  category: 'Agents',
  tier: 'pro',
  source: 'https://www.affectui.com/components/fan-out-grid',
} satisfies ComponentMeta
