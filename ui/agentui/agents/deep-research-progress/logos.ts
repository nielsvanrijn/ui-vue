// A generic PDF mark for the demo
import { defineComponent, h } from 'vue'

function logo(name: string, body: string, color?: string) {
  return defineComponent({
    name,
    setup: () => () => h('svg', { viewBox: '0 0 24 24', width: '1em', height: '1em', 'aria-hidden': 'true', style: color ? { color } : undefined, innerHTML: body }),
  })
}

export const PdfLogo = logo('PdfLogo', '<rect width="24" height="24" rx="5" fill="#E5252A"/><path fill="none" stroke="#fff" stroke-width="1.1" stroke-linejoin="round" transform="translate(1.2 1.2) scale(.9)" d="M6.5 17.5c2-1.2 3.6-4.3 4.4-7.6.4-1.7.2-3.4-.7-3.4-1 0-1.1 1.8-.4 3.6 1 2.6 3.4 5 6.2 5.6 1.4.3 2.4-.1 2.3-.8-.2-.9-2.2-1-4.7-.4-3 .7-6.4 2.4-7.1 3Z"/>')
