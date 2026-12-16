<script setup lang="ts">
/** Content that changes without a jump: the old one fades out underneath while the new one fades in */
defineProps<{ id: string }>()
defineSlots<{ default?: () => unknown }>()

const hide = (el: Element) => el.setAttribute('aria-hidden', 'true')
</script>

<template>
  <span class="amac-swap">
    <Transition enter-active-class="amac-swap-in" leave-active-class="amac-swap-out" @before-leave="hide">
      <span :key="id" class="amac-swap-item"><slot /></span>
    </Transition>
  </span>
</template>

<style>
.amac-swap { display: inline-grid; min-width: 0; }
.amac-swap-item { grid-area: 1 / 1; display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-width: 0; }
.amac-swap-in { animation: amac-in 300ms ease backwards; }
.amac-swap-out { animation: amac-out 220ms ease both; }

@keyframes amac-in { from { opacity: 0; filter: blur(2px); } }
@keyframes amac-out { from { opacity: 1; } to { opacity: 0; filter: blur(2px); } }

@media (prefers-reduced-motion: reduce) {
  .amac-swap-in, .amac-swap-out { animation: none !important; }
}
</style>
