import { shade, type Bytes } from '../shades'

export type Rgb = [number, number, number]

/** Resolves CSS colours (vars, oklch, …) to 0–1 RGB by painting them */
export function resolver(host: Element) {
  const probe = document.createElement('span')
  probe.style.display = 'none'
  host.appendChild(probe)
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  return {
    of(css: string): Rgb | undefined {
      probe.style.color = ''
      probe.style.color = css
      if (!c || !probe.style.color) return undefined
      c.clearRect(0, 0, 1, 1)
      c.fillStyle = getComputedStyle(probe).color
      c.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data
      return a ? [r! / 255, g! / 255, b! / 255] : undefined
    },
    done: () => probe.remove(),
  }
}

export function isDark(host: Element) {
  if (!getComputedStyle(host).getPropertyValue('--ui-bg').trim()) return matchMedia('(prefers-color-scheme: dark)').matches
  const at = resolver(host)
  const bg = at.of('var(--ui-bg)')
  at.done()
  return !!bg && 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2] < 0.5
}

/** The papers of a burst: the given colours, or tints of a single one */
export function papers(host: Element, colors: string[] | undefined, color: string | undefined, fallback: string[]): Rgb[] {
  const at = resolver(host)
  let found: Rgb[] = []
  if (colors?.length) found = colors.map(at.of).filter(c => !!c)
  else if (color && at.of(color)) {
    const base = at.of(color)!
    const plain = base.map(v => Math.round(v * 255)) as Bytes
    const tone = (l: (l: number) => number, c: (c: number) => number, turn = 0) => shade(plain, l, c, turn).map(v => v / 255) as Rgb
    found = [
      base,
      tone(l => l + (1 - l) * 0.42, c => c * 0.7),
      tone(l => l * 0.8, c => c, -6),
      tone(l => l + (1 - l) * 0.12, c => c, 14),
      tone(() => 0.95, c => c * 0.18),
    ]
  }
  if (!found.length) found = fallback.map(at.of).filter(c => !!c)
  at.done()
  return found
}
