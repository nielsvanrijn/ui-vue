import { createClips, rectOf } from '../space'

/** Width in px of the fade along a clipping edge */
const SOFT = 16

/** A strip of the canvas to clear, soft on one side; all in canvas px along one axis */
interface Cut { across: boolean, start: number, length: number, from: number, to: number }

/**
 * The fade of `createClipFade`, split in two: `measure` reads the layout, `paint` only draws.
 * An effect whose surroundings rest can then draw every frame without touching the layout.
 */
export function createEdges() {
  const clips = createClips()
  const cuts: Cut[] = []

  function add(across: boolean, size: number, at: number, gap: number, scale: number, way: 1 | -1) {
    const from = at * scale
    if (gap < 4 || (way > 0 ? from <= 0 : from >= size)) return
    const to = from + Math.min(SOFT, gap) * scale * way
    cuts.push({ across, from, to, start: way > 0 ? 0 : to, length: way > 0 ? to : size - to })
  }

  return {
    /** `box` is the canvas's `rectOf` at scale `k` */
    measure(cv: HTMLCanvasElement, box: DOMRect, k: number) {
      cuts.length = 0
      const found = clips.of(cv)
      if (!cv.parentElement || !found.length || !box.width) return
      const inner = rectOf(cv.parentElement, k)
      const scale = cv.width / box.width
      for (const { el, x, y } of found) {
        const r = rectOf(el, k)
        if (x) {
          add(true, cv.width, r.left - box.left, inner.left - r.left, scale, 1)
          add(true, cv.width, r.right - box.left, r.right - inner.right, scale, -1)
        }
        if (y) {
          add(false, cv.height, r.top - box.top, inner.top - r.top, scale, 1)
          add(false, cv.height, r.bottom - box.top, r.bottom - inner.bottom, scale, -1)
        }
      }
    },
    /** Call after drawing a frame */
    paint(ctx: CanvasRenderingContext2D) {
      if (!cuts.length) return
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalCompositeOperation = 'destination-out'
      ctx.globalAlpha = 1
      for (const { across, from, to, start, length } of cuts) {
        const fade = across ? ctx.createLinearGradient(from, 0, to, 0) : ctx.createLinearGradient(0, from, 0, to)
        for (const [stop, a] of [[0, 1], [0.3, 0.8], [0.7, 0.2], [1, 0]] as const) fade.addColorStop(stop, `rgba(0,0,0,${a})`)
        ctx.fillStyle = fade
        if (across) ctx.fillRect(start, 0, length, ctx.canvas.height)
        else ctx.fillRect(0, start, ctx.canvas.width, length)
      }
    },
    /** Call when the effect ends, as the page may be different next time */
    reset() {
      clips.reset()
      cuts.length = 0
    },
  }
}
