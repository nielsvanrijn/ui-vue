<script lang="ts">
const PETAL = 'M22 23C15 19.5 11 9 16.4 3.4Q19 1.6 22 5Q25 1.6 27.6 3.4C33 9 29 19.5 22 23Z'
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { WEEK } from './data'

const props = defineProps<{
  /** Part of today's habits that is done, 0–1 */
  part: number
}>()

const today = 3
const days = computed(() => WEEK.map((d, i) => {
  const part = i === today ? props.part : d.part
  const state = part === undefined ? 'still to come' : part >= 1 ? 'complete' : `${Math.round(part * 100)}% done`
  return { ...d, part, today: i === today, label: `${d.name} ${d.date}, ${state}` }
}))
</script>

<template>
  <ol class="flex justify-between" aria-label="This week">
    <li v-for="d in days" :key="d.date" class="flex w-11 flex-col items-center gap-1.5" :aria-label="d.label" :aria-current="d.today ? 'date' : undefined">
      <span class="text-xs/4" :class="d.today ? 'font-semibold text-highlighted' : 'text-muted'" aria-hidden="true">{{ d.letter }}</span>
      <span class="relative grid size-11 place-items-center" :class="d.part !== undefined && d.part >= 1 && 'hbw-full'" aria-hidden="true">
        <svg viewBox="0 0 44 44" class="absolute inset-0">
          <g class="hbw-flower">
            <path v-for="n in 5" :key="n" :d="PETAL" :transform="`rotate(${(n - 1) * 72} 22 22)`" />
          </g>
          <g v-if="d.part !== undefined" class="hbw-ring">
            <circle cx="22" cy="22" r="17" />
            <circle v-if="d.part > 0" class="hbw-arc" cx="22" cy="22" r="17" pathLength="100" :stroke-dasharray="`${d.part * 100} 100`" transform="rotate(-90 22 22)" />
          </g>
        </svg>
        <span
          class="hbw-date relative text-[13px]/4 tabular-nums"
          :class="[d.today ? 'font-semibold' : 'font-medium', d.part === undefined ? 'text-dimmed' : 'text-highlighted']"
        >{{ d.date }}</span>
      </span>
    </li>
  </ol>
</template>

<style>
.hbw-flower {
  fill: var(--hab-bloom);
  opacity: 0;
  scale: 0.4;
  rotate: -50deg;
  transform-origin: 22px 22px;
  transition: opacity 0.3s, scale 0.8s cubic-bezier(0.2, 1.3, 0.4, 1), rotate 0.8s cubic-bezier(0.2, 0.9, 0.3, 1);
}

.hbw-full .hbw-flower {
  opacity: 1;
  scale: 1;
  rotate: 0deg;
}

.hbw-full .hbw-date {
  color: var(--hab-bloom-ink);
}

.hbw-ring {
  fill: none;
  stroke: var(--ui-border-accented);
  stroke-width: 2.5;
  transition: opacity 0.3s;
}

.hbw-arc {
  stroke: var(--ui-text-highlighted);
  stroke-linecap: round;
  transition: stroke-dasharray 0.6s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.hbw-full .hbw-ring {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .hbw-flower,
  .hbw-ring,
  .hbw-arc {
    transition: none;
  }
}
</style>
