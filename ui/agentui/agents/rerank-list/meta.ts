import type { ComponentMeta } from '../../../types'

export default {
  name: 'Rerank List',
  description: 'What a search found for a question and what a reranker kept – each chunk with its similarity and relevance, and a line that cuts off what goes into the prompt.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 600, phone: { height: 0 } },
} satisfies ComponentMeta
