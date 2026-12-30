const SOLID = /^rgb\(|^(?:color|oklch|oklab|lab|lch)\([^/]*\)$/

/** The colour behind an element: the first solid background up the tree, for something that covers up in that colour */
export function groundOf(el: Element | null | undefined) {
  for (let e = el; e; e = e.parentElement) {
    const color = getComputedStyle(e).backgroundColor
    if (SOLID.test(color)) return color
  }
  return undefined
}
