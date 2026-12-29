import type { ComponentMeta } from '../../../types'
import { SPARKS_SUPPORT } from '../../effects/electric-sparks/support'

export default {
  name: 'Confirm phrase',
  description: 'A "type X to confirm" field with a confirm button: lightning on focus, sparks from the caret per letter, an error jolt on a mismatch, an armed button that keeps zapping and a full discharge on confirm. Accessible, theme colours, reduced motion.',
  category: 'Inputs',
  support: SPARKS_SUPPORT,
} satisfies ComponentMeta
