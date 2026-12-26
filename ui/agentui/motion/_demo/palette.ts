import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { FoldedColors } from '../apricot-gradient/folded'

// Demo-only helpers for the gradient settings panels: one picked colour becomes a palette

export const PRESETS = [
  { name: 'Coral', color: '#f2735b' },
  { name: 'Violet', color: '#8b6cf0' },
  { name: 'Lime', color: '#8cc63f' },
  { name: 'Ocean', color: '#2f7fe0' },
]

export function useDark() {
  const dark = ref(false)
  let mo: MutationObserver | undefined
  onMounted(() => {
    const read = () => (dark.value = document.documentElement.classList.contains('dark'))
    read()
    mo = new MutationObserver(read)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  })
  onBeforeUnmount(() => mo?.disconnect())
  return dark
}

export function hsl(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => v / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (!d) return [0, 0, l * 100]
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [(h * 60 + 360) % 360, s * 100, l * 100]
}

export const css = (h: number, s: number, l: number) => `hsl(${Math.round((h + 360) % 360)} ${Math.round(s)}% ${Math.round(l)}%)`

// Same steps as the built-in folded sets: a tinted paper, a pale and a deep tone, and a neighbouring accent hue
export function foldedPalette(hex: string, dark: boolean): FoldedColors {
  const [h, s] = hsl(hex)
  const sat = Math.max(35, Math.min(80, s))
  return dark
    ? ['#111113', css(h, sat * 0.5, 14), css(h, sat * 0.6, 38), css(h, sat * 0.8, 62), css(h + 40, sat * 0.6, 46)]
    : [css(h, 40, 97), css(h, sat * 0.6, 81), css(h, sat * 0.6, 57), css(h, sat, 36), css(h + 40, sat, 76)]
}
