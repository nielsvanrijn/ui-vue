import { levelOf, watchPace } from '../../../device'
import { densityOf } from '../space'
import { SPARKS_SUPPORT } from './support'

/** Shortest time in ms between two pictures of the lighter version */
const LIGHT_GAP = 12

/** Full or lighter for one engine, and the timing of the page while it draws */
export function createPace() {
  let light = false
  let stop: (() => void) | undefined
  return {
    /** Fewer strokes per line and fewer sparks */
    get light() {
      return light
    },
    /** Canvas px per layout px. The level changes only while the canvas is empty */
    density(cv: HTMLCanvasElement, zoom: number) {
      if (!cv.width) light = levelOf(SPARKS_SUPPORT) === 'lighter'
      return densityOf(zoom, light ? 1.5 : 3)
    },
    /** Whether this frame is left out, `gap` ms after the last picture */
    skips: (gap: number) => light && gap < LIGHT_GAP,
    start() {
      stop ??= watchPace()
    },
    rest() {
      stop?.()
      stop = undefined
    },
  }
}
