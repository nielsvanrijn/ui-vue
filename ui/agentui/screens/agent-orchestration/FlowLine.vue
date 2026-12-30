<script lang="ts">
const SEG = 46
const PERIOD = 1700

/** Box around the points of a path made by linkPath, with room for its stroke */
function boxOf(d: string) {
  const xs: number[] = []
  const ys: number[] = []
  let x = 0
  let y = 0
  for (const [, cmd, rest] of d.matchAll(/([MVHQ])([^MVHQ]*)/g)) {
    const n = rest!.trim().split(/[\s,]+/).map(Number)
    if (cmd === 'V') y = n[0]!
    else if (cmd === 'H') x = n[0]!
    else [x, y] = n.slice(-2) as [number, number]
    xs.push(x)
    ys.push(y)
  }
  const left = Math.min(...xs) - 2
  const top = Math.min(...ys) - 2
  return { left, top, width: Math.max(...xs) + 2 - left, height: Math.max(...ys) + 2 - top }
}

/** The segment runs from tail to head as a straight gradient; only bends need frames of their own */
function framesOf(d: string, ox: number, oy: number) {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', d)
  const total = path.getTotalLength()
  if (!total) return []
  const full = total + SEG
  const n = Math.ceil(full / 2)
  const all = Array.from({ length: n + 1 }, (_, i) => {
    const head = (i / n) * full
    const a = path.getPointAtLength(Math.max(0, head - SEG))
    const b = path.getPointAtLength(Math.min(total, head))
    return { at: i / n, x: a.x - ox, y: a.y - oy, len: Math.hypot(b.x - a.x, b.y - a.y), turn: Math.atan2(b.y - a.y, b.x - a.x) }
  })
  all[0]!.turn = all[1]!.turn
  all[n]!.turn = all[n - 1]!.turn
  const mid = (k: 'x' | 'y' | 'len' | 'turn', i: number) => Math.abs(all[i - 1]![k] + all[i + 1]![k] - 2 * all[i]![k])
  return all
    .filter((_, i) => i === 0 || i === n || mid('x', i) + mid('y', i) + mid('len', i) > 0.01 || mid('turn', i) > 0.001)
    .map(f => ({ offset: f.at, transform: `translate(${f.x.toFixed(2)}px, ${f.y.toFixed(2)}px) rotate(${f.turn.toFixed(4)}rad) scaleX(${(f.len / SEG).toFixed(4)})` }))
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useOnScreen } from '../../../motion'

/** A lit segment that runs along a connector. The line is a still mask; only a gradient moves under it, off the main thread */
const props = defineProps<{ d: string, playing: boolean, /** How far along the loop it starts, in ms */ from: () => number }>()

const box = computed(() => boxOf(props.d))
const mask = computed(() => {
  const { left, top, width, height } = box.value
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${left} ${top} ${width} ${height}"><path d="${props.d}" fill="none" stroke="#000" stroke-width="2"/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
})

const root = ref<HTMLElement>()
const light = ref<HTMLElement>()
const on = useOnScreen(root)
let run: Animation | undefined
const steer = () => (on.value && props.playing ? run?.play() : run?.pause())
function build() {
  const at = run?.currentTime ?? props.from()
  run?.cancel()
  run = light.value?.animate(framesOf(props.d, box.value.left, box.value.top), { duration: PERIOD, iterations: Infinity })
  if (run) run.currentTime = at
  steer()
}
onMounted(() => {
  build()
  watch(() => props.d, build, { flush: 'post' })
  watch([on, () => props.playing], steer)
})
onBeforeUnmount(() => run?.cancel())
</script>

<template>
  <div
    ref="root"
    class="ao-flow"
    aria-hidden="true"
    :style="{ left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, WebkitMaskImage: mask, maskImage: mask }"
  >
    <i ref="light" class="ao-flow__light" />
  </div>
</template>
