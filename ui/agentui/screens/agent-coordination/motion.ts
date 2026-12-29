const EASE = 'cubic-bezier(0.32, 0.72, 0.24, 1)'
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

interface Box { x: number, y: number, w: number, h: number }
interface Card extends Box { el: HTMLElement, column: string }

/**
 * Cards that glide between columns. The board is the positioned parent of every [data-task]; [data-strip] and
 * [data-done] mark a folded column and the done row at a column's foot. Call snap() before the DOM changes and play() after.
 */
export function useBoardMotion(board: () => HTMLElement | null | undefined, lead: () => HTMLElement | null | undefined) {
  let before: Map<string, Card> | undefined
  let strips = new Map<string, Box>()
  const running = new Map<string, { anim: Animation, x: number, y: number }>()
  const ghosts = new Set<HTMLElement>()

  // On screen, in the board's own pixels: the docs stage may scale the screen
  function seen(el: HTMLElement, root: HTMLElement): Box {
    const o = root.getBoundingClientRect()
    const k = root.offsetWidth ? o.width / root.offsetWidth : 1
    const r = el.getBoundingClientRect()
    return { x: (r.left - o.left) / k, y: (r.top - o.top) / k, w: r.width / k, h: r.height / k }
  }
  // Where layout puts it, whatever is animating
  const laid = (el: HTMLElement): Box => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight })
  const all = (root: HTMLElement, attr: string) => [...root.querySelectorAll<HTMLElement>(`[${attr}]`)]

  function snap() {
    const root = board()
    before = undefined
    if (!root || reduced()) return
    before = new Map(all(root, 'data-task').map(el => [el.dataset.task!, { ...seen(el, root), el, column: el.dataset.column ?? '' }]))
    strips = new Map(all(root, 'data-strip').map(el => [el.dataset.strip!, seen(el, root)]))
  }

  function run(id: string, el: HTMLElement, to: Box, frames: Keyframe[], options: KeyframeAnimationOptions) {
    running.get(id)?.anim.cancel()
    const anim = el.animate(frames, { easing: EASE, ...options })
    running.set(id, { anim, x: to.x, y: to.y })
    anim.onfinish = () => {
      if (running.get(id)?.anim === anim) running.delete(id)
    }
  }

  // A copy of a card that left the board, on its way to the done row or a folded column
  function leave(root: HTMLElement, from: Card, to: Box) {
    const ghost = from.el.cloneNode(true) as HTMLElement
    for (const a of ['data-task', 'data-column', 'draggable']) ghost.removeAttribute(a)
    ghost.setAttribute('aria-hidden', 'true')
    ghost.inert = true
    ghost.classList.add('acd-ghost')
    ghost.style.width = `${from.w}px`
    ghost.style.height = `${from.h}px`
    root.append(ghost)
    ghosts.add(ghost)
    const anim = ghost.animate([
      { transform: `translate(${from.x}px, ${from.y}px)`, opacity: 1 },
      { opacity: 1, offset: 0.55 },
      { transform: `translate(${to.x}px, ${to.y}px) scale(${Math.min(1, to.w / from.w)}, ${Math.min(1, to.h / from.h)})`, opacity: 0 },
    ], { duration: 600, easing: EASE, fill: 'both' })
    anim.onfinish = anim.oncancel = () => {
      ghosts.delete(ghost)
      ghost.remove()
    }
  }

  /** where: the column a task sits in now, and whether it is done. deal: the cards come out of the lead's mark */
  function play(where: (id: string) => { column: string, done: boolean } | undefined, deal = false) {
    const prev = before
    const root = board()
    before = undefined
    if (!prev || !root) return
    const now = new Set<string>()
    const mark = deal ? lead() : undefined
    const origin = mark && seen(mark, root)
    all(root, 'data-task').forEach((el, i) => {
      const id = el.dataset.task!
      now.add(id)
      const to = laid(el)
      const from = prev.get(id)
      if (origin) {
        return run(id, el, to, [
          { opacity: 0, transformOrigin: '0 0', transform: `translate(${origin.x - to.x}px, ${origin.y - to.y}px) scale(0.3)` },
          { opacity: 1, offset: 0.4 },
          { opacity: 1, transformOrigin: '0 0', transform: 'none' },
        ], { duration: 640, delay: Math.min(i, 12) * 90, fill: 'backwards' })
      }
      if (!from) {
        const strip = strips.get(el.dataset.column ?? '')
        if (strip) return
        return run(id, el, to, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 240 })
      }
      const busy = running.get(id)
      if (busy && from.el === el && Math.abs(busy.x - to.x) < 0.5 && Math.abs(busy.y - to.y) < 0.5) return
      // offsetLeft is whole pixels, so less than one is no move
      const far = (d: number) => (Math.abs(d) < 1 ? 0 : d)
      const dx = far(from.x - to.x)
      const dy = far(from.y - to.y)
      if (!dx && !dy) return
      const zIndex = from.column === el.dataset.column ? 2 : 3
      run(id, el, to, [{ transform: `translate(${dx}px, ${dy}px)`, zIndex }, { transform: 'none', zIndex }], { duration: 600 })
    })
    for (const [id, from] of prev) {
      if (now.has(id)) continue
      running.get(id)?.anim.cancel()
      running.delete(id)
      const at = where(id)
      if (!at || (!at.done && at.column === from.column)) continue
      const target = all(root, 'data-strip').find(el => el.dataset.strip === at.column) ?? (at.done ? all(root, 'data-done').find(el => el.dataset.done === at.column) : undefined)
      if (target) leave(root, from, target.dataset.strip === undefined ? laid(target) : { ...laid(target), h: 36 })
    }
  }

  function stop() {
    running.forEach(r => r.anim.cancel())
    running.clear()
    ghosts.forEach(g => g.remove())
    ghosts.clear()
  }
  return { snap, play, stop }
}
