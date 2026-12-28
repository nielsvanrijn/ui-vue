const COPIED = [
  'color', 'background-color', 'opacity', 'font-family', 'font-weight', 'font-style', 'text-align', 'white-space',
  'overflow-x', 'overflow-y', 'text-overflow', 'font-size', 'line-height', 'letter-spacing',
  'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
  'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
  'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
]

/**
 * A copy of `el` as it looks now, so hover and focus stay as they were at the press. `rectOf` measures in the
 * px the copy is laid out in. Elements inside `el` hold either text or other elements, not both.
 */
export function ghostOf(el: HTMLElement, rectOf: (el: Element) => DOMRect): HTMLElement {
  // A row that comes back is still hidden itself
  const veiled = getComputedStyle(el).visibility === 'hidden'
  const copy = (from: HTMLElement | SVGElement, home?: DOMRect): Node | undefined => {
    const style = getComputedStyle(from)
    if (style.display === 'none' || (!veiled && style.visibility === 'hidden') || Number(style.opacity) < 0.02) return
    const r = rectOf(from)
    if (!r.width || !r.height) return
    const svg = from instanceof SVGElement
    const to = svg ? from.cloneNode(true) as SVGElement : document.createElement('div')
    for (const p of COPIED) to.style.setProperty(p, style.getPropertyValue(p))
    Object.assign(to.style, {
      position: home ? 'absolute' : 'relative',
      boxSizing: 'border-box',
      left: home ? `${r.left - home.left}px` : '',
      top: home ? `${r.top - home.top}px` : '',
      width: `${r.width}px`,
      height: `${r.height}px`,
    })
    if (svg) return to
    for (const child of from.childNodes) {
      if (child instanceof Text) {
        if (child.data.trim()) to.append(child.data)
      }
      else if (child instanceof HTMLElement || child instanceof SVGElement) {
        const node = copy(child, r)
        if (node) to.append(node)
      }
    }
    return to
  }
  return copy(el) as HTMLElement
}
