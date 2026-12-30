import type { ObjectDirective } from 'vue'

/** One stretch of the run, in scene seconds, as keyframes */
export interface Ride { from: number, to: number, frames: Keyframe[] }

/**
 * Plays everything that moves with the run as browser animations on one shared clock:
 * a carrier that slides by at an even pace, and rides for what grows or draws in on top of it.
 */
export function createRides(speed: () => number) {
  const rides = new Map<Element, { spec: Ride, key: string, anim?: Animation }>()
  let carrier: Animation | undefined
  let origin = 0
  let playing = false

  const ms = (seconds: number) => (seconds / Math.max(0.001, speed())) * 1000
  const keyOf = (r: Ride) => `${r.from}|${r.to}|${JSON.stringify(r.frames)}`

  function sync(a: Animation) {
    if (!carrier) return
    if (carrier.playState === 'running' && carrier.startTime != null) {
      a.startTime = carrier.startTime
      return
    }
    a.pause()
    a.currentTime = carrier.currentTime
  }
  function begin(el: Element, r: { spec: Ride, anim?: Animation }) {
    r.anim?.cancel()
    r.anim = undefined
    if (!carrier) return
    r.anim = el.animate(r.spec.frames, { delay: ms(r.spec.from - origin), duration: ms(r.spec.to - r.spec.from), fill: 'both' })
    sync(r.anim)
  }
  const syncAll = () => rides.forEach(r => r.anim && sync(r.anim))
  function drop(el: Element) {
    rides.get(el)?.anim?.cancel()
    rides.delete(el)
  }
  function put(el: Element, spec: Ride | undefined) {
    if (!spec) return drop(el)
    const key = keyOf(spec)
    if (rides.get(el)?.key === key) return
    const r = { spec, key, anim: rides.get(el)?.anim }
    rides.set(el, r)
    begin(el, r)
  }

  const vRide: ObjectDirective<Element, Ride | undefined> = {
    mounted: (el, b) => put(el, b.value),
    updated: (el, b) => put(el, b.value),
    beforeUnmount: drop,
  }

  function play(on: boolean) {
    playing = on
    if (!carrier) return
    if (!on) {
      const now = carrier.currentTime
      carrier.pause()
      // Setting the time ends the pause at once, so nothing moves on by a frame
      carrier.currentTime = now
      syncAll()
      return
    }
    const a = carrier
    a.play()
    a.ready.then(() => a === carrier && syncAll()).catch(() => {})
  }

  return {
    vRide,
    play,
    /** (Re)starts the clock at `now`, with times counted from `start`; `frames` move the carrier until `end` */
    carry(el: HTMLElement, frames: Keyframe[], start: number, end: number, now: number) {
      carrier?.cancel()
      carrier = undefined
      if (typeof el.animate !== 'function') return
      origin = start
      carrier = el.animate(frames, { duration: ms(end - start), fill: 'both' })
      carrier.pause()
      carrier.currentTime = ms(now - start)
      rides.forEach((r, x) => begin(x, r))
      if (playing) play(true)
    },
    /** Scene seconds on the clock */
    now: () => (carrier ? origin + (Number(carrier.currentTime ?? 0) / 1000) * speed() : undefined),
    stop() {
      carrier?.cancel()
      carrier = undefined
      rides.forEach(r => r.anim?.cancel())
      rides.clear()
    },
  }
}
