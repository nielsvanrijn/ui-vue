import type { ComponentMeta } from '../../../types'

export default {
  name: 'Run Controls',
  description: 'Every control a running agent needs, in one composer – stop it, resume from the word it stopped at, retry, steer it mid-answer or queue what\'s next, with Chat or Act.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 600, tablet: { height: 0 } },
} satisfies ComponentMeta
