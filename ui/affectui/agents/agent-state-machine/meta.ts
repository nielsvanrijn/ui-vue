import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent State Machine',
  description: 'One agent as a state diagram – every state a card, every transition a line with a count of how often the run took it, retries as loops and the current state glowing.',
  category: 'Agents',
  tier: 'pro',
  source: 'https://www.affectui.com/components/agent-state-machine',
} satisfies ComponentMeta
