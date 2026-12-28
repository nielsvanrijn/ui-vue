export interface Clip { el: HTMLElement, x: boolean, y: boolean }

const lengths = (transform: string): [number, number] => {
  if (!transform || transform === 'none') return [1, 1]
  const m = new DOMMatrix(transform)
  // Column lengths, so turning and tilting don't count as scaling
  return [Math.hypot(m.m11, m.m12, m.m13), Math.hypot(m.m21, m.m22, m.m23)]
}

/** How much the CSS transforms on an element and its ancestors scale it on screen; 1 without any */
export function scaleOf(el: HTMLElement): number {
  const rect = el.getBoundingClientRect()
  if (Math.abs(rect.width - el.offsetWidth) < 1 && Math.abs(rect.height - el.offsetHeight) < 1) return 1
  let area = 1
  for (let up: HTMLElement | null = el; up; up = up.parentElement) {
    const { transform, scale } = getComputedStyle(up)
    const [w, h] = lengths(transform)
    area *= w * h
    if (scale && scale !== 'none') {
      const [x = 1, y = x] = scale.split(' ').map(Number)
      area *= Math.abs(x * y)
    }
  }
  return Math.max(0.02, Math.sqrt(area)) || 1
}

/**
 * `getBoundingClientRect` in layout px, for a canvas scaled by `scale`: positions and sizes then match the
 * element's computed styles and the canvas's own px. Compare it only with rects and points at the same scale.
 */
export function rectOf(el: Element | Range, scale: number): DOMRect {
  const r = el.getBoundingClientRect()
  return scale === 1 ? r : new DOMRect(r.left / scale, r.top / scale, r.width / scale, r.height / scale)
}

/** A point in client coordinates, in the same px as `rectOf` */
export function pointOf<T extends { x: number, y: number }>(at: T, scale: number): { x: number, y: number } {
  return { x: at.x / scale, y: at.y / scale }
}

/** Canvas px per layout px: as sharp as the screen at any scale, without drawing more px than it shows */
export const densityOf = (scale: number, max = 3) => Math.min(window.devicePixelRatio || 1, max) * scale

/** Whether a box holds its fixed descendants, as the viewport otherwise does */
function holdsFixed(css: CSSStyleDeclaration) {
  return css.transform !== 'none' || css.perspective !== 'none' || css.filter !== 'none'
    || (css.scale || 'none') !== 'none' || (css.rotate || 'none') !== 'none' || (css.translate || 'none') !== 'none'
    || (css.backdropFilter || 'none') !== 'none'
    || /paint|layout|strict|content/.test(css.contain) || /transform|perspective|filter|scale|rotate|translate/.test(css.willChange)
}

/** The ancestors that clip an element on screen, without those a fixed or absolute box on the way up escapes */
export function clipsOf(from: HTMLElement): Clip[] {
  const found: Clip[] = []
  let { position } = getComputedStyle(from)
  for (let el = from.parentElement; el && el !== document.body; el = el.parentElement) {
    const css = getComputedStyle(el)
    const escaped = position === 'fixed' ? !holdsFixed(css) : position === 'absolute' && css.position === 'static' && !holdsFixed(css)
    if (escaped) continue
    position = css.position
    const x = css.overflowX !== 'visible'
    const y = css.overflowY !== 'visible'
    if (x || y) found.push({ el, x, y })
  }
  return found
}

/** `clipsOf` for a running effect: looks again now and then, as a view can go full screen meanwhile */
export function createClips() {
  let clips: Clip[] | undefined
  let at = 0
  return {
    of(cv: HTMLElement) {
      const now = performance.now()
      if (!clips || now - at > 400) {
        clips = clipsOf(cv)
        at = now
      }
      return clips
    },
    reset() {
      clips = undefined
    },
  }
}

/**
 * The part of a canvas that no clipping ancestor or side of the window cuts off: left, top, right and bottom
 * in the canvas's own px. `host` is the canvas's `rectOf` at that scale.
 */
export function openPart(host: DOMRect, clips: Clip[], scale: number, w = host.width, h = host.height): [number, number, number, number] {
  let l = Math.max(0, -host.left)
  let t = 0
  let r = Math.min(w, document.documentElement.clientWidth / scale - host.left)
  let b = h
  for (const { el, x, y } of clips) {
    const box = rectOf(el, scale)
    if (x) {
      l = Math.max(l, box.left - host.left)
      r = Math.min(r, box.right - host.left)
    }
    if (y) {
      t = Math.max(t, box.top - host.top)
      b = Math.min(b, box.bottom - host.top)
    }
  }
  return [l, t, r, b]
}
