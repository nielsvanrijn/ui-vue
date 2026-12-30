import type { ComponentMeta } from '../../../types'
import { AVATARS_SUPPORT } from './support'

export default {
  name: 'Bot avatars',
  description: 'Small 3D characters for AI agents, in plush fur or glossy plastic. They look around while idle, hop while they work and sleep when they are off.',
  category: 'Agents',
  tier: 'free',
  support: AVATARS_SUPPORT,
  stage: { height: 720, phone: { height: 900 } },
} satisfies ComponentMeta
