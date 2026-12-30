<script lang="ts">
const LENGTH = 36
// Where the middle of a streak starts, and how far before the end it stops
const EDGE = 18.5

const cache = new Map<string, Keyframe[]>()

/** The streak travels as a straight band; the lane's mask bends it, so only bends need frames of their own */
function framesOf(d: string) {
  const known = cache.get(d)
  if (known) return known
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', d)
  const total = path.getTotalLength()
  // Lanes start and end level, so they run on level past both ends
  const point = (s: number) => {
    const p = path.getPointAtLength(Math.min(total, Math.max(0, s)))
    return { x: p.x + Math.min(0, s) + Math.max(0, s - total), y: p.y }
  }
  const n = Math.max(2, Math.ceil(total / 2))
  const all = Array.from({ length: n + 1 }, (_, i) => {
    const mid = -EDGE + (i / n) * total
    const a = point(mid - LENGTH / 2)
    const b = point(mid + LENGTH / 2)
    return { at: i / n, x: a.x, y: a.y, len: Math.hypot(b.x - a.x, b.y - a.y), turn: Math.atan2(b.y - a.y, b.x - a.x) }
  })
  const bend = (k: 'x' | 'y' | 'len' | 'turn', i: number) => Math.abs(all[i - 1]![k] + all[i + 1]![k] - 2 * all[i]![k])
  const frames = all
    .filter((_, i) => i === 0 || i === n || bend('x', i) + bend('y', i) + bend('len', i) > 0.01 || bend('turn', i) > 0.001)
    .map(f => ({ offset: f.at, transform: `translate(${f.x.toFixed(2)}px, ${f.y.toFixed(2)}px) rotate(${f.turn.toFixed(4)}rad) scaleX(${(f.len / LENGTH).toFixed(4)})` }))
  if (cache.size > 40) cache.clear()
  cache.set(d, frames)
  return frames
}
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps<{
  /** The lane it follows */
  d: string
  /** Seconds from start to end */
  dur: number
  /** How far along it starts, 0–1 */
  from: number
  playing: boolean
}>()
const emit = defineEmits<{ done: [] }>()

const el = ref<HTMLElement>()
let run: Animation | undefined
function build() {
  const at = run?.currentTime ?? props.from * props.dur * 1000
  run?.cancel()
  run = el.value?.animate(framesOf(props.d), { duration: props.dur * 1000, fill: 'both' })
  if (!run) return
  run.currentTime = at
  run.onfinish = () => emit('done')
  if (!props.playing) run.pause()
}
onMounted(() => {
  build()
  watch(() => props.d, build, { flush: 'post' })
  watch(() => props.playing, on => (on ? run?.play() : run?.pause()))
})
onBeforeUnmount(() => run?.cancel())
</script>

<template>
  <i ref="el" class="mrt-streak" />
</template>
