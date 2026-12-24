import type { ComponentMeta } from '../../../types'

export default {
  name: 'Permission Request',
  description: 'An agent asks for one specific right – who, why and exactly what will happen – and you allow it once, for an hour or always; then it folds into one line with Revoke.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 620, tablet: { height: 0 } },
} satisfies ComponentMeta
