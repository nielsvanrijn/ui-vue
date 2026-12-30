/**
 * Calls `step` every `gap` ms, or every frame without a gap, until it returns false. The slow pace is a timer on purpose:
 * asking for every frame restyles all running animations on the page each time. Returns a function that stops it.
 */
export function pace(step: (now: number) => boolean, gap = 0) {
  let id = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const next = () => {
    if (gap) timer = setTimeout(run, gap)
    else id = requestAnimationFrame(run)
  }
  const run = () => {
    if (step(performance.now())) next()
  }
  next()
  return () => {
    cancelAnimationFrame(id)
    clearTimeout(timer)
  }
}
