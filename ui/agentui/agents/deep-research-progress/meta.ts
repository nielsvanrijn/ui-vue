import type { ComponentMeta } from '../../../types'

export default {
  name: 'Deep Research Progress',
  description: 'An agent researching a question – the sources it finds on the left, the report taking shape section by section on the right, a line running from each source to the section it feeds.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 640, tablet: { height: 0, padding: '45px 12px 12px' }, phone: { padding: '52px 12px 12px' } },
} satisfies ComponentMeta
