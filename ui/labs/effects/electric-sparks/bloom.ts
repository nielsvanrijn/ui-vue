/** Spreads the drawn light softly and lets it linger, on small off-screen canvases */
export function createBloom() {
  // Fresh frame and lingering light at a quarter size, then two wider blurs
  let levels: CanvasRenderingContext2D[] = []
  let width = 0
  let height = 0

  function fit(cv: HTMLCanvasElement) {
    if (!levels.length) {
      for (let i = 0; i < 4; i++) {
        const ctx = document.createElement('canvas').getContext('2d')
        if (!ctx) return false
        levels.push(ctx)
      }
    }
    if (width === cv.width && height === cv.height) return true
    width = cv.width
    height = cv.height
    levels.forEach((ctx, i) => {
      const div = [4, 4, 8, 16][i]!
      ctx.canvas.width = Math.max(1, Math.ceil(width / div))
      ctx.canvas.height = Math.max(1, Math.ceil(height / div))
      ctx.imageSmoothingQuality = 'medium'
    })
    return true
  }

  function copy(from: HTMLCanvasElement, to: CanvasRenderingContext2D, op: GlobalCompositeOperation, alpha: number) {
    to.globalCompositeOperation = op
    to.globalAlpha = alpha
    to.drawImage(from, 0, 0, to.canvas.width, to.canvas.height)
  }

  /** Adds the bloom to `ctx`; `linger` is the afterglow's time constant in seconds. `lighter` leaves the widest blur out */
  function apply(ctx: CanvasRenderingContext2D, dt: number, dark: boolean, strength: number, linger: number, lighter = false) {
    const cv = ctx.canvas
    if (!cv.width || !cv.height || !fit(cv)) return
    const [fresh, trail, mid, wide] = levels as [CanvasRenderingContext2D, CanvasRenderingContext2D, CanvasRenderingContext2D, CanvasRenderingContext2D]
    copy(cv, fresh, 'copy', 1)
    const fade = 1 - Math.exp(-dt / linger)
    trail.globalCompositeOperation = 'destination-out'
    trail.globalAlpha = fade
    trail.fillRect(0, 0, trail.canvas.width, trail.canvas.height)
    copy(fresh.canvas, trail, 'lighter', Math.min(1, fade * 1.2))
    copy(trail.canvas, fresh, 'lighter', 0.6)
    copy(fresh.canvas, mid, 'copy', 1)
    if (!lighter) {
      copy(mid.canvas, wide, 'copy', 1)
      copy(wide.canvas, mid, 'lighter', 0.9)
    }
    copy(mid.canvas, fresh, dark ? 'lighter' : 'source-over', 0.8)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    // On light backgrounds the haze goes behind the lines, so they stay crisp
    ctx.globalCompositeOperation = dark ? 'lighter' : 'destination-over'
    ctx.globalAlpha = strength
    ctx.drawImage(fresh.canvas, 0, 0, cv.width, cv.height)
    ctx.restore()
  }

  function clear() {
    for (const ctx of levels) ctx.canvas.width = ctx.canvas.height = 0
    levels = []
    width = height = 0
  }

  return { apply, clear }
}
