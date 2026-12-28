<script lang="ts">
/** Size of the mockup around a 390 px wide screen */
const PHONE = { w: 434.7, h: 886.1 }
const GAP = 76
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import HabitPhone from './HabitPhone.vue'
import { createHabitDay } from './useHabitDay'
import type { HabitMoment } from './data'

const props = withDefaults(defineProps<{
  /** How far the day is when the screen opens */
  moment?: HabitMoment
}>(), {
  moment: 'halfway',
})

const day = createHabitDay(props.moment)

const root = useTemplateRef<HTMLElement>('root')
const size = ref({ w: 1440, h: 848 })
let observer: ResizeObserver | undefined

const two = computed(() => size.value.w >= 760)
const zoom = computed(() => {
  const across = two.value ? (size.value.w - GAP - 48) / 2 : size.value.w - 24
  return Math.max(0.4, Math.min(1.15, (size.value.h - 44) / PHONE.h, across / PHONE.w))
})

onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    if (entry) size.value = { w: entry.contentRect.width, h: entry.contentRect.height }
  })
  if (root.value) observer.observe(root.value)
})

onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div ref="root" class="hab relative flex h-full items-center justify-center" :style="{ gap: `${GAP}px` }">
    <HabitPhone :day="day" :zoom="zoom" label="Dayloom, today" />
    <HabitPhone v-if="two" :day="day" :zoom="zoom" start="streaks" label="Dayloom, streaks" />
  </div>
</template>

<style>
.hab {
  --hab-app: #f6f6f7;
  --hab-card: #fff;
  --hab-line: rgb(0 0 0 / 0.07);
  --hab-fire: #c2410c;
  --hab-fire-soft: #fbd9c4;
  --hab-bloom: #f7bfce;
  --hab-bloom-ink: #5c1a2e;
  --hab-water: #0ea5e9;
}

.dark .hab {
  --hab-app: #0c0c0e;
  --hab-card: #1a1a1d;
  --hab-line: rgb(255 255 255 / 0.08);
  --hab-fire: #d9531a;
  --hab-fire-soft: #4a2111;
  --hab-bloom: #9b4a62;
  --hab-bloom-ink: #fff;
}

.hab-press {
  transition: scale 0.25s cubic-bezier(0.3, 1.5, 0.5, 1), background-color 0.2s, color 0.2s;
}

.hab-press:active:not(:disabled) {
  scale: 0.97;
}

.hab-focus:focus-visible {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 2px;
}

/* A number that changed rolls up into place */
.hab-roll-enter-active,
.hab-roll-leave-active {
  transition: translate 0.45s cubic-bezier(0.2, 0.9, 0.25, 1), opacity 0.3s;
}

.hab-roll-leave-active {
  position: absolute;
}

.hab-roll-enter-from {
  translate: 0 45%;
  opacity: 0;
}

.hab-roll-leave-to {
  translate: 0 -45%;
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .hab-press,
  .hab-roll-enter-active,
  .hab-roll-leave-active {
    transition: none;
  }

  .hab-press:active:not(:disabled) {
    scale: none;
  }
}
</style>
