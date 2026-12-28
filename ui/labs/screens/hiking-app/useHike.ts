import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { elevationAt, type Trail } from './hikeData'

/** Seconds a whole trail takes here, and the breather at every stop */
const WALK = 24
const BREATHER = 1.5

/** Walks a trail in fast time, with a short rest at every stop */
export function useHike() {
  const trail = ref<Trail>()
  const part = ref(0)
  /** Number of stops reached */
  const reached = ref(0)
  const paused = ref(false)

  const minutes = computed(() => (trail.value?.minutes ?? 0) * part.value)
  const elevation = computed(() => trail.value ? elevationAt(trail.value, part.value) : 0)
  const atTop = computed(() => !!trail.value && reached.value === trail.value.stops.length)

  let raf = 0
  let last = 0
  let rest = 0
  let owed = 0
  let reduced = false

  function walk(dt: number) {
    const stops = trail.value!.stops
    const from = stops[reached.value - 1]?.part ?? 0
    const to = stops[reached.value]!.part
    // Slower round the stops, so arriving and leaving are not a jolt
    const pace = Math.min(1, 0.22 + Math.min(part.value - from, to - part.value) / 0.05)
    part.value = Math.min(to, part.value + dt * pace / WALK)
    if (to - part.value > 1e-4) return
    part.value = to
    reached.value++
    rest = BREATHER
  }

  function tick(now: number) {
    raf = 0
    if (!trail.value || paused.value || atTop.value) return
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (rest > 0) rest -= dt
    else {
      owed += dt
      // With reduced motion the marker takes a step now and then instead of gliding
      if (!reduced || owed > 1) {
        walk(owed)
        owed = 0
      }
    }
    raf = requestAnimationFrame(tick)
  }

  function go() {
    if (raf) return
    last = performance.now()
    raf = requestAnimationFrame(tick)
  }

  /** Sets out, or drops in further up at `from` */
  function start(on: Trail, from = 0) {
    trail.value = on
    part.value = from
    reached.value = on.stops.filter(s => s.part <= from).length
    paused.value = false
    rest = 1.2
    owed = 0
    go()
  }

  function pause(on = !paused.value) {
    paused.value = on
    if (!on) go()
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    trail.value = undefined
    part.value = reached.value = 0
    paused.value = false
  }

  onMounted(() => reduced = matchMedia('(prefers-reduced-motion: reduce)').matches)
  onBeforeUnmount(stop)

  return { trail, part, reached, paused, minutes, elevation, atTop, start, pause, stop }
}
