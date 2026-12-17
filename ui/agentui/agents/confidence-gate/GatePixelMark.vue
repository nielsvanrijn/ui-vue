<script lang="ts">
const CYCLE = 1200
const STEP = 120

/** A 3×3 pattern from an id, mirrored left to right, never fewer than five squares */
function pattern(id: string) {
  let h = 2166136261
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0
  for (let k = 0; k < 32; k++) {
    const bits = (h >>> k) & 63
    const cells = [0, 1, 2].flatMap((r) => {
      const a = (bits >> (r * 2)) & 1
      const b = (bits >> (r * 2 + 1)) & 1
      return [a, b, a]
    })
    if (cells.filter(Boolean).length >= 5) return cells
  }
  return [1, 1, 1, 0, 1, 0, 1, 0, 1]
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps<{
  id?: string
  /** All nine squares – the person mark */
  full?: boolean
  busy?: boolean
}>()

const cells = computed(() => (props.full ? Array.from({ length: 9 }, () => 1) : pattern(props.id || 'agent')))
const delays = Array.from({ length: 9 }, (_, i) => (Math.floor(i / 3) + (i % 3)) * STEP)

// When busy ends, every square plays out its current twinkle instead of snapping back
const active = ref(false)
const counts = ref<(number | undefined)[]>([])
let started = 0
let stop: ReturnType<typeof setTimeout> | undefined

watch(() => props.busy, (busy) => {
  clearTimeout(stop)
  if (busy) {
    if (!active.value) started = performance.now()
    counts.value = []
    active.value = true
    return
  }
  if (!active.value) return
  const elapsed = performance.now() - started
  counts.value = delays.map(d => Math.max(1, Math.ceil((elapsed - d) / CYCLE)))
  const end = Math.max(...delays.map((d, i) => d + counts.value[i]! * CYCLE)) - elapsed
  stop = setTimeout(() => {
    active.value = false
    counts.value = []
  }, end + 20)
}, { immediate: true })
onBeforeUnmount(() => clearTimeout(stop))
</script>

<template>
  <span class="cgt-mark" :data-busy="active || undefined" :data-person="full || undefined" aria-hidden="true">
    <i
      v-for="(on, i) in cells"
      :key="i"
      :data-on="on ? '' : undefined"
      :style="{ animationDelay: `${delays[i]}ms`, animationIterationCount: counts[i] }"
    />
  </span>
</template>
