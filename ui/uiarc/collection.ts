import type { CollectionMeta } from '../types'

export default {
  name: 'uiarc.dev',
  description: 'The pieces of Arc (uiarc.dev) that Nuxt UI lacks, for Vue: charts, text effects, navigation, agent displays, carousels, special inputs and loaders.',
  source: { name: 'Arc', url: 'https://uiarc.dev', author: 'Elia Kuratli', repo: 'https://github.com/kuratlielia/uiarc' },
  license: { name: 'MIT', holder: '© 2026 Elia Kuratli', file: 'LICENSE' },
  notice: 'Made purely as inspiration: an unofficial, AI-made remake of components from Arc (uiarc.dev) by Elia Kuratli, for Vue and Nuxt UI. It is not affiliated with or endorsed by Arc. The free components are ported under Arc\'s MIT license (© 2026 Elia Kuratli). Items marked "Own build" are written from scratch after the public pages and contain none of the Arc Pro source. For the real thing, use the official Arc.',
  icon: 'i-lucide-chart-no-axes-column',
  accent: '#1a6be0',
  categoryOrder: ['Charts', 'Agents', 'Text', 'Media', 'Inputs', 'Buttons', 'Navigation', 'Data display', 'Feedback'],
} satisfies CollectionMeta
