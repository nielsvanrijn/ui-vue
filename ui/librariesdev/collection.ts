import type { CollectionMeta } from '../types'

export default {
  name: 'libraries.dev',
  description: 'The open-source UI effects of Libraries.dev, for Vue: distortion waves between views, liquid metal, gooey shapes, border beams, thinking orbs, bot avatars, voice visuals and image reveals.',
  source: { name: 'Libraries.dev', url: 'https://github.com/Jakubantalik/Libraries.dev', author: 'Jakub Antalik' },
  license: { name: 'MIT', holder: '© 2026 Jakub Antalik', file: 'LICENSE' },
  notice: 'This is an unofficial, AI-made Vue port of the open-source React libraries of Libraries.dev by Jakub Antalik. It is not affiliated with or endorsed by Libraries.dev. The code is ported under its MIT license (© 2026 Jakub Antalik); the Pro content, the Studio and the on-device models are not used. Liquid metal also contains shaders from Paper Shaders (© Paper Design, Inc., Apache License 2.0). If you like these effects, please support the official Libraries.dev.',
  icon: 'i-lucide-sparkles',
  accent: '#f43f5e',
  categoryOrder: ['Transitions', 'Surfaces', 'Agents', 'Voice'],
} satisfies CollectionMeta
