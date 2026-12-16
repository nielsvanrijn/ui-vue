import type { ComponentMeta } from '../../../types'

export default {
  name: 'Inference Trace',
  description: 'One request to a local model as a waterfall – loading, prefill, decode and streaming on one time axis, with time to first token and tokens per second.',
  category: 'Data display',
  tier: 'pro',
  source: 'https://www.affectui.com/components/inference-trace',
} satisfies ComponentMeta
