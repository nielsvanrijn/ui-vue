import type { ComponentMeta } from '../../../types'
import { MEMOJI_SUPPORT } from './support'

const models = import.meta.glob('./models/*.glb', { query: '?url' })

export default {
  name: 'Memoji avatar',
  description: 'A 3D Memoji as the face of an AI agent. It looks around while idle, ponders with a thought cloud, ticks off tasks while it works, lets off steam when it works hard and dozes off when it is done.',
  category: 'Agents',
  // The models stay out of the repo, and there is nothing to show without them
  hidden: !Object.keys(models).length,
  support: MEMOJI_SUPPORT,
  stage: { height: 620, phone: { height: 820 } },
} satisfies ComponentMeta
