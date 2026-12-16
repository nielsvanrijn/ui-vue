<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import MessageSwap from './MessageSwap.vue'

/** The message itself, crossfading when `version` changes while the block eases to its new height */
defineProps<{ version: string | number }>()
defineSlots<{ default?: () => unknown }>()

const inner = ref<HTMLElement>()
const height = ref<number>()
let ro: ResizeObserver | undefined
onMounted(() => {
  const el = inner.value
  if (!el || typeof ResizeObserver === 'undefined') return
  ro = new ResizeObserver(() => (height.value = el.offsetHeight))
  ro.observe(el)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div class="amac-text" :style="height === undefined ? undefined : { height: `${height}px` }">
    <div ref="inner" class="amac-text-inner" dir="auto">
      <MessageSwap :id="String(version)" class="amac-text-swap">
        <slot />
      </MessageSwap>
    </div>
  </div>
</template>

<style>
.amac-text { overflow: hidden; transition: height 360ms cubic-bezier(0.22, 1, 0.36, 1); }
.amac-text-inner { min-width: 0; overflow-wrap: anywhere; }
.amac-text-swap { display: grid; }
.amac-text-swap > .amac-swap-item { display: block; }
.amac-text-swap > .amac-swap-in { animation: amac-text-in 420ms ease backwards; }
.amac-text-swap > .amac-swap-out { animation: amac-out 260ms ease both; }
@keyframes amac-text-in { from { opacity: 0; filter: blur(3px); } }

@media (prefers-reduced-motion: reduce) {
  .amac-text { transition: none; }
}
</style>
