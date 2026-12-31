import type { ComponentMeta } from '../../../types'

export default {
  name: 'DNS resolution',
  description: 'A domain name becomes an address: the query hops from the resolver along the DNS servers, and the next lookup comes straight from the cache.',
  category: 'Data display',
  tier: 'pro',
  stage: { height: 660, phone: { height: 740 } },
} satisfies ComponentMeta
