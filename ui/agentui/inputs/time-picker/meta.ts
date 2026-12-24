import type { ComponentMeta } from '../../../types'

export default {
  name: 'Time Picker',
  description: 'A time of day you type or pick – a list every few minutes with a gliding highlight, 12 or 24 hours by locale, min and max, and typing that understands 930, 9:30 pm or 21.30.',
  category: 'Inputs',
  tier: 'free',
  stage: { height: 560, padding: '72px 24px 40px', align: 'start', phone: { height: 560, padding: '72px 12px 24px' } },
} satisfies ComponentMeta
