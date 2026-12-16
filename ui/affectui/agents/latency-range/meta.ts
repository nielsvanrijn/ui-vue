import type { ComponentMeta } from '../../../types'

export default {
  name: 'Latency Range',
  description: 'How fast an agent answers, hour by hour, like a blood-pressure chart – every hour as a bar from p50 to p95, pink above the target, the latest large and in blue.',
  category: 'Agents',
  tier: 'pro',
  source: 'https://www.affectui.com/components/latency-range',
} satisfies ComponentMeta
