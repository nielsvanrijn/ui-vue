import type { ComponentMeta } from '../../../types'

export default {
  name: 'Tree View',
  description: 'A nested list of folders and files, or any hierarchy – branches that grow open, thin level guides, one selected row, and the full tree keyboard pattern with type-ahead.',
  category: 'Data display',
  tier: 'free',
  stage: { height: 480, padding: '40px 32px', tablet: { height: 0, padding: '40px 12px 16px' }, phone: { padding: '40px 12px 16px' } },
} satisfies ComponentMeta
