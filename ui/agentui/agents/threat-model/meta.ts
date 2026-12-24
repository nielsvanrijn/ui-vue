import type { ComponentMeta } from '../../../types'

export default {
  name: 'Threat Model',
  description: 'Where an agent\'s data goes, as a data-flow diagram with trust boundaries – every flow says what it carries, and personal data leaving unredacted turns red with its fix.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 640, tablet: { height: 0, padding: '45px 12px 12px' }, phone: { padding: '52px 12px 12px' } },
} satisfies ComponentMeta
