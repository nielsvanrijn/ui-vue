import { scaleOf } from '../../effects/space'

export interface Point { x: number, y: number }
export interface Box { x: number, y: number, w: number, h: number }

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function middle(el: Element): Point {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

/** The lines of text in an element as the browser broke them, in client coordinates */
export function linesOf(el: HTMLElement): Box[] {
  const out: Box[] = []
  const near = 9 * scaleOf(el)
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  while (walker.nextNode()) {
    range.selectNodeContents(walker.currentNode)
    for (const r of range.getClientRects()) {
      if (r.width < 1) continue
      const line = out.at(-1)
      if (line && Math.abs(line.y - r.top) < near) {
        const right = Math.max(line.x + line.w, r.right)
        line.x = Math.min(line.x, r.left)
        line.w = right - line.x
      }
      else out.push({ x: r.left, y: r.top, w: r.width, h: r.height })
    }
  }
  return out
}

/** Cuts lines into short pieces of uneven length, so the smoke follows the front instead of a whole line */
export function pieces(lines: Box[], size: number): Box[] {
  return lines.flatMap((l) => {
    const n = Math.max(1, Math.round(l.w / size))
    const cuts = Array.from({ length: n + 1 }, (_, i) => i && i < n ? (i + (Math.random() - 0.5) * 0.5) / n : i / n)
    return cuts.slice(1).map((c, i) => ({ ...l, x: l.x + cuts[i]! * l.w, w: (c - cuts[i]!) * l.w }))
  })
}

/** Chrome before 120 only knows the prefixed name */
function mask(el: HTMLElement, image: string) {
  el.style.webkitMaskImage = image
  el.style.maskImage = image
}

const EDGE = 110
/** Ms per layout px the front travels, and how long the smoke gets to rise before the text gives way */
export const PACE = 1.1
const LEAD = 260

/** Wipes an element away from a point outwards, or back in. Returns a stop function */
export function wipe(el: HTMLElement, from: Point, open: boolean, done: () => void) {
  const r = el.getBoundingClientRect()
  const k = scaleOf(el)
  const x = (from.x - r.left) / k
  const y = (from.y - r.top) / k
  const w = r.width / k
  const h = r.height / k
  const far = Math.max(Math.hypot(x, y), Math.hypot(w - x, y), Math.hypot(x, h - y), Math.hypot(w - x, h - y))
  const [inner, outer] = open ? ['#000', 'transparent'] : ['transparent', '#000']
  const start = performance.now()
  let raf = 0
  const step = (now: number) => {
    const t = Math.max(0, now - start - (open ? 0 : LEAD))
    const edge = t / (open ? 0.6 : PACE)
    if (edge - EDGE > far) {
      mask(el, '')
      done()
      return
    }
    mask(el, `radial-gradient(circle at ${x.toFixed(1)}px ${y.toFixed(1)}px, ${inner} ${Math.max(0, edge - EDGE).toFixed(1)}px, ${outer} ${edge.toFixed(1)}px)`)
    raf = requestAnimationFrame(step)
  }
  step(start)
  return () => {
    cancelAnimationFrame(raf)
    mask(el, '')
  }
}
