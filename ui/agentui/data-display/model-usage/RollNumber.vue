<script setup lang="ts">
defineProps<{ value: string }>()
</script>

<template>
  <span class="mus-roll">
    <Transition name="mus-roll">
      <span :key="value">{{ value }}</span>
    </Transition>
  </span>
</template>

<style>
.mus-roll { display: inline-grid; }
.mus-roll > * { grid-area: 1 / 1; white-space: nowrap; }
.mus-roll-enter-active,
.mus-roll-leave-active { transition: transform 0.52s cubic-bezier(0.65, 0, 0.35, 1), opacity 0.52s cubic-bezier(0.65, 0, 0.35, 1), filter 0.52s cubic-bezier(0.65, 0, 0.35, 1); }
.mus-roll-enter-from { transform: translateY(70%); opacity: 0; filter: blur(2px); }
.mus-roll-leave-to { transform: translateY(-70%); opacity: 0; filter: blur(2px); }
@media (prefers-reduced-motion: reduce) {
  .mus-roll-enter-active, .mus-roll-leave-active { transition: none; }
}
</style>
