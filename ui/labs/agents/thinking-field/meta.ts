import type { ComponentMeta } from '../../../types'

export default {
  name: 'Thinking field',
  description: 'Rings of compass needles that show what an agent is doing, drawn for 64, 32 and 20 px. The needles swing from one state to the next and end up as a tick.',
  category: 'Agents',
  stage: { height: 640, phone: { height: 860 } },
} satisfies ComponentMeta
