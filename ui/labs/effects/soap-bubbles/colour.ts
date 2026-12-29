import type { Rgb } from './film'

/** Resolves any CSS colour (vars, oklch, …) to 0–1 RGB by painting it */
export function resolve(host: Element, css: string): Rgb | undefined {
  const probe = document.createElement('span')
  probe.hidden = true
  probe.style.color = css
  if (!probe.style.color) return undefined
  host.append(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  const cv = document.createElement('canvas')
  cv.width = cv.height = 1
  const ctx = cv.getContext('2d', { willReadFrequently: true })
  if (!ctx) return undefined
  ctx.fillStyle = computed
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
  return a ? [r! / 255, g! / 255, b! / 255] : undefined
}

export function isDark(host: Element) {
  if (!getComputedStyle(host).getPropertyValue('--ui-bg').trim()) return matchMedia('(prefers-color-scheme: dark)').matches
  const bg = resolve(host, 'var(--ui-bg)')
  return !!bg && 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2] < 0.5
}

/** The tints a bubble can take; none leaves the film its own colours */
export function tintsOf(host: Element, colors: string[] | undefined, color: string | undefined): Rgb[] {
  const given = colors?.length ? colors : color ? [color] : []
  return given.map(c => resolve(host, c)).filter(c => !!c)
}
