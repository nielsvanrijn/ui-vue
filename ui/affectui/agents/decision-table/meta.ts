import type { ComponentMeta } from '../../../types'

export default {
  name: 'Decision Table',
  description: 'An agent deciding by a DMN decision table – the request on top, rules below checked row by row until the matching rule lights up with its outputs.',
  category: 'Agents',
  tier: 'pro',
  source: 'https://www.affectui.com/components/decision-table',
} satisfies ComponentMeta
