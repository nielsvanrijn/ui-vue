import { onBeforeUnmount, onMounted, type Ref } from 'vue'

// Shared by Frost Cloud and Glow Cloud: the cloud's shape and its motion

/** Puffs that melt into one shape through a soft "goo" filter */
export const PUFFS = [
  { cx: 115, cy: 93, r: 43 },
  { cx: 163, cy: 111, r: 39 },
  { cx: 156, cy: 155, r: 31 },
  { cx: 107, cy: 155, r: 35 },
  { cx: 72, cy: 126, r: 34 },
]
/** Fills the middle between the puffs */
export const CORE = { x: 80, y: 100, width: 80, height: 65 }
/** Two wide pills, close together, a little below the middle */
export const EYES = { y: 106, w: 18, h: 31, left: 96.5, right: 127.5 }
export const CX = 120
export const CY = 120
const BOTTOM = 180

/** Idle glances: straight, left, right, up and to the side, down and to the side */
const GLANCES = [
  { x: 0, y: 0 },
  { x: -1, y: 0.05 },
  { x: 1, y: -0.05 },
  { x: 0, y: 0 },
  { x: 0.65, y: -0.55 },
  { x: -0.7, y: 0.35 },
]

export const about = (x: number, y: number, t: string) => `translate(${x} ${y}) ${t} translate(${-x} ${-y})`

export function eyePill(x: number) {
  return { x, y: EYES.y, width: EYES.w, height: EYES.h, rx: EYES.w / 2 }
}

export interface CloudParts {
  root: Ref<HTMLElement | undefined>
  float: Ref<SVGGElement | undefined>
  turn: Ref<SVGGElement | undefined>
  eyes: Ref<SVGGElement | undefined>
  leftEye: Ref<SVGGElement | undefined>
  rightEye: Ref<SVGGElement | undefined>
  shine: Ref<SVGEllipseElement | undefined>
  shadow: Ref<SVGEllipseElement | undefined>
}

/** Floats, breathes, glances around, blinks, follows the pointer and bounces on click – only while on screen */
export function useCloudMotion(parts: CloudParts, followPointer: () => boolean) {
  let cleanup: (() => void) | undefined

  onMounted(() => {
    const el = parts.root.value
    if (!el) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const look = { x: 0, y: 0, vx: 0, vy: 0 }
    const target = { x: 0, y: 0 }
    const squish = { p: 0, v: 0 }
    let pointer = false
    let nextGlance = 1.2
    let nextBlink = 1.8
    let blinkAt = -1
    let blinkTwice = false
    let winkAt = -1
    let frame = 0
    let last = 0
    let time = 0

    const blinkScale = (since: number, length = 0.16) => (since < 0 || since > length ? 1 : 1 - 0.9 * Math.sin((since / length) * Math.PI))

    const draw = () => {
      const float = still ? 0 : Math.sin(time * 1.1) * 5
      const breathe = still ? 0 : Math.sin(time * 1.1 + Math.PI / 2) * 0.012
      const sy = 1 + breathe - squish.p * 0.12
      const sx = 1 - breathe + squish.p * 0.1
      parts.float.value?.setAttribute('transform', `translate(0 ${float.toFixed(2)}) ${about(CX, BOTTOM, `scale(${sx.toFixed(4)} ${sy.toFixed(4)})`)}`)
      // Turning: the body shifts and tilts a little, the eyes move further, the shine slides the other way
      parts.turn.value?.setAttribute('transform', `translate(${(look.x * 4).toFixed(2)} ${(look.y * 2).toFixed(2)}) ${about(CX, CY, `rotate(${(look.x * 2.5).toFixed(2)}) scale(${(1 - Math.abs(look.x) * 0.025).toFixed(4)} 1)`)}`)
      parts.eyes.value?.setAttribute('transform', `translate(${(look.x * 12).toFixed(2)} ${(look.y * 7).toFixed(2)})`)
      parts.shine.value?.setAttribute('transform', `translate(${(-look.x * 7).toFixed(2)} ${(-look.y * 3).toFixed(2)})`)
      const both = blinkAt < 0 ? 1 : Math.min(blinkScale(time - blinkAt), blinkTwice ? blinkScale(time - blinkAt - 0.26) : 1)
      const wink = blinkScale(time - winkAt, 0.34)
      const eyeY = EYES.y + EYES.h / 2
      parts.leftEye.value?.setAttribute('transform', about(EYES.left + EYES.w / 2, eyeY, `scale(1 ${both.toFixed(3)})`))
      parts.rightEye.value?.setAttribute('transform', about(EYES.right + EYES.w / 2, eyeY, `scale(1 ${Math.min(both, wink).toFixed(3)})`))
      // The shadow shrinks and fades as the cloud rises
      const lift = (float + 5) / 10
      parts.shadow.value?.setAttribute('transform', about(CX, 210, `scale(${(1 - lift * 0.12).toFixed(3)} 1)`))
      parts.shadow.value?.setAttribute('opacity', (0.34 - lift * 0.1).toFixed(3))
    }

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - (last || now)) / 1000)
      last = now
      time += dt

      if (!pointer && time > nextGlance) {
        const g = GLANCES[Math.floor(Math.random() * GLANCES.length)]!
        target.x = g.x
        target.y = g.y
        nextGlance = time + 1.4 + Math.random() * 2.2
      }
      if (time > nextBlink) {
        blinkAt = time
        blinkTwice = Math.random() < 0.25
        nextBlink = time + 2.4 + Math.random() * 3
      }

      // Springs: the gaze settles softly, the bounce wobbles out
      look.vx += ((target.x - look.x) * 70 - look.vx * 13) * dt
      look.vy += ((target.y - look.y) * 70 - look.vy * 13) * dt
      look.x += look.vx * dt
      look.y += look.vy * dt
      squish.v += (-squish.p * 220 - squish.v * 9) * dt
      squish.p += squish.v * dt

      draw()
      frame = requestAnimationFrame(tick)
    }

    const start = () => {
      if (frame || still) return
      last = 0
      frame = requestAnimationFrame(tick)
    }
    const stop = () => {
      cancelAnimationFrame(frame)
      frame = 0
    }
    // Reduced motion: only a click runs the loop, briefly
    const startOnce = () => {
      if (frame) return
      last = 0
      frame = requestAnimationFrame(tick)
    }

    const io = new IntersectionObserver(([e]) => (e?.isIntersecting ? start() : stop()))
    io.observe(el)

    const onMove = (e: PointerEvent) => {
      if (!followPointer()) return
      const r = el.getBoundingClientRect()
      pointer = true
      target.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2.4))
      target.y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2.4))
    }
    const onLeave = () => {
      pointer = false
      target.x = 0
      target.y = 0
      nextGlance = time + 1.2
    }
    let stillTimer: ReturnType<typeof setTimeout> | undefined
    const onDown = () => {
      squish.p = 0.9
      squish.v = 0
      winkAt = time + 0.12
      if (still) {
        startOnce()
        clearTimeout(stillTimer)
        stillTimer = setTimeout(stop, 1200)
      }
    }
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerleave', onLeave)
    el.addEventListener('pointerdown', onDown)
    draw()

    cleanup = () => {
      stop()
      clearTimeout(stillTimer)
      io.disconnect()
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerleave', onLeave)
      el.removeEventListener('pointerdown', onDown)
    }
  })

  onBeforeUnmount(() => cleanup?.())
}
