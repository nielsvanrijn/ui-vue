import type { ComponentMeta } from '../../../types'

export default {
  name: 'Repo Map',
  description: 'A codebase as a treemap with coding agents working on it – every file a tile as large as its lines, each agent hopping from file to file and coloring what it edits.',
  category: 'Agents',
  tier: 'pro',
  stage: { height: 560, tablet: { height: 0 } },
} satisfies ComponentMeta
