import type { ComponentMeta } from '../../../types'

export default {
  name: 'Guardrail Funnel',
  description: 'The guardrails an agent\'s traffic passes through, as a funnel – input check, PII redaction, tool allowlist, output check – with how many each stage stopped and what it caught.',
  category: 'Agents',
  tier: 'pro',
  source: 'https://www.affectui.com/components/guardrail-funnel',
} satisfies ComponentMeta
