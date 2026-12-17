import type { CollectionMeta } from '../types'

export default {
  name: 'agentui',
  description: 'Components for agent and AI interfaces, plus inputs, cards, navigation, blocks, illustrations, motion and full app screens.',
  source: { name: 'affectUI', url: 'https://www.affectui.com', author: 'Florian Höller' },
  license: { name: 'MIT', holder: '© 2026 Florian Höller', file: 'LICENSE' },
  notice: 'This is an unofficial, AI-made remake ("AI slop remake") of components from affectUI by Florian Höller, rebuilt for Vue and Nuxt UI. It is not affiliated with or endorsed by affectUI. The free components are ported under affectUI\'s MIT license (© 2026 Florian Höller). If you like these designs, please support the official affectUI.',
  icon: 'i-lucide-bot',
  accent: '#5bb7ea',
  categoryOrder: ['Agents', 'Chat', 'Inputs', 'Buttons', 'Cards', 'Data display', 'Feedback', 'Navigation', 'Text', 'Blocks', 'Screens', 'Illustrations', 'Motion'],
} satisfies CollectionMeta
