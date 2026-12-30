import { addTicker } from '../../../motion'

const HUE = /^beam-hue-/
const FADE = /^beam-fade-/

/**
 * Drives the endless animations of one beam from the page's shared clock: the light at 60 a second, the slow
 * colour drift at 30. The browser would work them out for every frame of a faster screen, and at different moments.
 */
export function runBeam(root: HTMLElement, id: string) {
  const own = root.getAnimations({ subtree: true }).filter((a) => {
    const name = (a as CSSAnimation).animationName ?? ''
    return name.startsWith('beam-') && name.endsWith(`-${id}`) && !FADE.test(name)
  })
  if (!own.length) return () => {}
  const light: Animation[] = []
  const hue: Animation[] = []
  for (const a of own) {
    a.pause()
    ;(HUE.test((a as CSSAnimation).animationName) ? hue : light).push(a)
  }
  const forward = (list: Animation[], dt: number) => {
    for (const a of list) a.currentTime = Number(a.currentTime ?? 0) + dt
  }
  let odd = false
  let held = 0
  return addTicker((dt) => {
    forward(light, dt)
    held += dt
    odd = !odd
    if (odd) return
    forward(hue, held)
    held = 0
  })
}
