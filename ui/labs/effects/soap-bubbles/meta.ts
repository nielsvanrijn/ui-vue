import type { ComponentMeta } from '../../../types'
import { BUBBLES_SUPPORT } from './support'

export default {
  name: 'Soap bubbles',
  description: 'Thin film with real interference colours: a button that is a bubble itself, dents under a finger and pops into mist, or bubbles that a press blows from any button.',
  category: 'Effects',
  support: BUBBLES_SUPPORT,
  stage: { height: 720, phone: { height: 780 } },
} satisfies ComponentMeta
