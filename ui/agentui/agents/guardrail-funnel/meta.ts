import type { ComponentMeta } from '../../../types'

export default {
  name: 'Guardrail Funnel',
  description: 'The guardrails an agent\'s traffic passes through, as a funnel – input check, PII redaction, tool allowlist, output check – with how many each stage stopped and what it caught.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 640, tablet: { height: 0, padding: '45px 12px 12px' }, phone: { padding: '52px 12px 12px' } },
} satisfies ComponentMeta
