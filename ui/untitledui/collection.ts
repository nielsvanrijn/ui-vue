import type { CollectionMeta } from '../types'

export default {
  name: 'untitledui',
  description: 'The distinctive pieces of Untitled UI that Nuxt UI lacks: featured icons, patterns and illustrations, badge groups, tags, progress circles, radar and gauge charts, and mockups.',
  source: { name: 'Untitled UI', url: 'https://github.com/untitleduico/react' },
  license: { name: 'MIT', holder: '© 2025 Untitled UI', file: 'LICENSE' },
  notice: 'This is an unofficial, AI-made remake of components from the open-source Untitled UI React repository, rebuilt for Vue and Nuxt UI. It is not affiliated with or endorsed by Untitled UI. The components are ported under its MIT license (© 2025 Untitled UI); Untitled UI PRO is not used. If you like these designs, please support the official Untitled UI.',
  icon: 'i-lucide-component',
  accent: '#7f56d9',
  categoryOrder: ['Foundations', 'Data display', 'Inputs', 'Charts', 'Navigation', 'Feedback', 'Buttons'],
  theme: 'uui-theme',
  // The original's preview: at least 320px tall with 128px above and below
  stage: { height: 320, padding: '128px 32px', phone: { height: 320, padding: '128px 16px' } },
} satisfies CollectionMeta
