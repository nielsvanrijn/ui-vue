import type { ComponentMeta } from '../../../types'

export default {
  name: 'Reasoning Summary',
  description: 'How an agent spent its time on one answer, in one small card – a bar with a segment per step, the time per kind, the models that took part and the sources it searched.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 720, tablet: { height: 600 }, phone: { height: 600 } },
} satisfies ComponentMeta
