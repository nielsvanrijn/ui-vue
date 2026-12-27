interface Clip { el: HTMLElement, x: boolean, y: boolean }

/** Width in px of the fade along a clipping edge */
const SOFT = 16

/** Fades a drawing out towards ancestors that clip the canvas, so it isn't cut off hard at their edge */
export function createClipFade() {
  let clips: Clip[] | undefined

  function find(cv: HTMLCanvasElement) {
    const found: Clip[] = []
    for (let el = cv.parentElement; el && el !== document.body; el = el.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(el)
      const x = overflowX !== 'visible'
      const y = overflowY !== 'visible'
      if (x || y) found.push({ el, x, y })
    }
    return found
  }

  /** Clears up to `at` and fades from there; `gap` is the room between that edge and the wrapper */
  function side(ctx: CanvasRenderingContext2D, across: boolean, at: number, gap: number, scale: number, way: 1 | -1) {
    const { width, height } = ctx.canvas
    const size = across ? width : height
    const from = at * scale
    if (gap < 4 || (way > 0 ? from <= 0 : from >= size)) return
    const to = from + Math.min(SOFT, gap) * scale * way
    const fade = across ? ctx.createLinearGradient(from, 0, to, 0) : ctx.createLinearGradient(0, from, 0, to)
    for (const [stop, a] of [[0, 1], [0.3, 0.8], [0.7, 0.2], [1, 0]] as const) fade.addColorStop(stop, `rgba(0,0,0,${a})`)
    ctx.fillStyle = fade
    const start = way > 0 ? 0 : to
    const length = way > 0 ? to : size - to
    if (across) ctx.fillRect(start, 0, length, height)
    else ctx.fillRect(0, start, width, length)
  }

  return {
    /** Left and right end, in canvas px, of the part no ancestor clips */
    room(cv: HTMLCanvasElement) {
      const box = cv.getBoundingClientRect()
      const room = { left: 0, right: box.width }
      clips ??= find(cv)
      for (const { el, x } of clips) {
        if (!x) continue
        const r = el.getBoundingClientRect()
        room.left = Math.max(room.left, r.left - box.left)
        room.right = Math.min(room.right, r.right - box.left)
      }
      return room
    },
    /** Call after drawing a frame */
    apply(ctx: CanvasRenderingContext2D) {
      const cv = ctx.canvas
      const inner = cv.parentElement?.getBoundingClientRect()
      const box = cv.getBoundingClientRect()
      clips ??= find(cv)
      if (!inner || !clips.length || !cv.width || !box.width) return
      const scale = cv.width / box.width
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalCompositeOperation = 'destination-out'
      ctx.globalAlpha = 1
      for (const { el, x, y } of clips) {
        const r = el.getBoundingClientRect()
        if (x) {
          side(ctx, true, r.left - box.left, inner.left - r.left, scale, 1)
          side(ctx, true, r.right - box.left, r.right - inner.right, scale, -1)
        }
        if (y) {
          side(ctx, false, r.top - box.top, inner.top - r.top, scale, 1)
          side(ctx, false, r.bottom - box.top, r.bottom - inner.bottom, scale, -1)
        }
      }
      ctx.restore()
    },
    /** Call when the effect ends, as the page may be different next time */
    reset() {
      clips = undefined
    },
  }
}
