import type { ComponentMeta } from '../../../types'

export default {
  name: 'Agent Metro Map',
  description: 'A multi-agent run drawn as a metro map – every agent a line, every step a station, lines meeting at an interchange where work is handed over, a train riding each one.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 720, tablet: { height: 0 }, phone: { height: 0 } },
} satisfies ComponentMeta
