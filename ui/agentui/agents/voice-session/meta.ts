import type { ComponentMeta } from '../../../types'

export default {
  name: 'Voice Session',
  description: 'A live voice call with an agent – both voices as audio waves with the pause between them measured, the words as they are spoken, voice-to-voice latency split up against a budget.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 640, phone: { height: 640 } },
} satisfies ComponentMeta
