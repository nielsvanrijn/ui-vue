import type { ComponentMeta } from '../../../types'

export default {
  name: 'Autonomy Dial',
  description: 'How much an agent may do on its own – a three-stop dial, and its real actions gliding between "Runs on its own" and "Asks you first", with a lock for what always asks.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 740, tablet: { height: 0, padding: '45px 12px' }, phone: { padding: '52px 12px' } },
} satisfies ComponentMeta
