const ICONS: Record<string, string> = {
  'Agents': 'i-lucide-bot',
  'Blocks': 'i-lucide-layout-template',
  'Buttons': 'i-lucide-mouse-pointer-click',
  'Cards': 'i-lucide-square-stack',
  'Charts': 'i-lucide-chart-pie',
  'Chat': 'i-lucide-messages-square',
  'Data display': 'i-lucide-chart-column',
  'Effects': 'i-lucide-zap',
  'Feedback': 'i-lucide-bell',
  'Foundations': 'i-lucide-layers',
  'Illustrations': 'i-lucide-shapes',
  'Inputs': 'i-lucide-text-cursor-input',
  'Motion': 'i-lucide-sparkles',
  'Navigation': 'i-lucide-compass',
  'Screens': 'i-lucide-monitor',
  'Text': 'i-lucide-type',
  'Variants': 'i-lucide-git-compare-arrows',
  'Showcase': 'i-lucide-sparkles',
}

export function categoryIcon(name: string) {
  return ICONS[name] ?? 'i-lucide-folder'
}
