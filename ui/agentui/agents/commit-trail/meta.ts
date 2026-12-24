import type { ComponentMeta } from '../../../types'

export default {
  name: 'Commit Trail',
  description: 'One line per commit on a blue trail – message, a colored tag for the kind of change and how long ago, open for who wrote it, and merges that fold the commits they brought in.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 620, tablet: { height: 560, padding: '45px 12px' }, phone: { height: 560, padding: '52px 12px' } },
} satisfies ComponentMeta
