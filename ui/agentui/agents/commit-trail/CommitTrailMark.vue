<script lang="ts">
/** An agent's own 3×3 pattern, mirrored left to right, from its name – never fewer than five squares */
function pattern(id: string) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  for (let k = 0; k < 64; k++) {
    const bits = (h >> (k % 26)) & 63
    const cells = [0, 1, 2].flatMap((r) => {
      const a = (bits >> (r * 2)) & 1
      const b = (bits >> (r * 2 + 1)) & 1
      return [a, b, a]
    })
    if (cells.filter(Boolean).length >= 5) return cells
    h = (h * 1103515245 + 12345) >>> 0
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1]
}
</script>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{ id: string, color?: string, size?: number }>(), { size: 12 })
const cells = computed(() => pattern(props.id || 'agent'))
</script>

<template>
  <span
    class="inline-grid shrink-0"
    :style="{ gridTemplateColumns: `repeat(3, ${size / 4}px)`, gridAutoRows: `${size / 4}px`, gap: `${size / 8}px`, color: color ?? 'var(--ui-cmtc-mark)' }"
    aria-hidden="true"
  >
    <i v-for="(on, i) in cells" :key="i" :style="{ borderRadius: `${size / 16}px`, background: on ? 'currentColor' : 'transparent' }" />
  </span>
</template>
