import type { ComponentMeta } from '../../../types'

export default {
  name: 'Code Block',
  description: 'Code to read and copy – a header with the file name or language and a copy button, line numbers, highlighted lines, long lines that scroll inside and a small built-in colorizer.',
  category: 'Text',
  tier: 'free',
  stage: { height: 460, padding: '40px 24px', phone: { height: 460, padding: '56px 12px 24px' } },
} satisfies ComponentMeta
