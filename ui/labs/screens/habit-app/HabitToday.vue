<script setup lang="ts">
import { computed } from 'vue'
import HabitStreakCard from './HabitStreakCard.vue'
import HabitWaterCard from './HabitWaterCard.vue'
import HabitWeekStrip from './HabitWeekStrip.vue'
import { TODAY } from './data'
import { daysOf, plural, type HabitDay } from './useHabitDay'

const props = defineProps<{ day: HabitDay }>()

const emit = defineEmits<{
  /** Something was logged here; `pause` is how long its effect needs in ms */
  logged: [pause: number]
}>()

/** The habit that gets the card; the others are plain rows */
const featured = computed(() => props.day.habits[0])
const rest = computed(() => props.day.habits.slice(1))
const left = computed(() => props.day.total - props.day.done)

function toggle(id: string, pause: number) {
  props.day.toggle(id)
  emit('logged', pause)
}
</script>

<template>
  <div>
    <header class="flex items-baseline justify-between px-1">
      <h2 class="text-[30px]/9 font-semibold tracking-tight text-highlighted">
        {{ TODAY.name }}
      </h2>
      <p class="text-[15px]/5 text-muted tabular-nums" aria-live="polite">
        {{ left ? `${left} to go` : 'All done' }}
      </p>
    </header>

    <HabitWeekStrip :part="day.done / day.total" class="mt-4" />

    <HabitStreakCard v-if="featured" :habit="featured" class="mt-5" @toggle="toggle(featured.id, 1500)" />
    <HabitWaterCard :day="day" class="mt-3" @landed="emit('logged', 1100)" />

    <ul class="hbt-list mt-3 rounded-[24px] px-4 py-1">
      <li v-for="habit in rest" :key="habit.id">
        <button
          type="button"
          class="hbt-row hab-focus flex h-14 w-full cursor-pointer items-center gap-3 rounded-xl text-left"
          role="checkbox"
          :aria-checked="habit.done"
          :aria-label="`${habit.name}, ${plural(daysOf(habit), 'day')} in a row`"
          @click="toggle(habit.id, 650)"
        >
          <span class="hbt-check grid size-6 shrink-0 place-items-center rounded-full" :class="habit.done && 'hbt-on'">
            <svg viewBox="0 0 16 16" class="size-4" aria-hidden="true"><path d="M3.6 8.4 6.8 11.4 12.4 5" pathLength="1" /></svg>
          </span>
          <span class="min-w-0 flex-1 truncate text-[15px]/5 font-medium text-highlighted">{{ habit.name }}</span>
          <span class="text-[13px]/5 text-muted tabular-nums">{{ daysOf(habit) ? plural(daysOf(habit), 'day') : 'New' }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>

<style>
.hbt-list {
  background: var(--hab-card);
  box-shadow: inset 0 0 0 1px var(--hab-line);
}

.hbt-list li + li {
  border-top: 1px solid var(--hab-line);
}

.hbt-check {
  box-shadow: inset 0 0 0 1.75px var(--ui-border-accented);
  transition: background-color 0.2s, box-shadow 0.2s, scale 0.35s cubic-bezier(0.3, 1.8, 0.5, 1);
}

.hbt-row:hover .hbt-check:not(.hbt-on) {
  box-shadow: inset 0 0 0 1.75px var(--ui-text-muted);
}

.hbt-row:active .hbt-check {
  scale: 0.86;
}

.hbt-on {
  background: var(--ui-bg-inverted);
  box-shadow: none;
}

.hbt-check path {
  fill: none;
  stroke: var(--ui-bg);
  stroke-width: 2.1;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  opacity: 0;
  transition: stroke-dashoffset 0.28s 0.06s ease-out, opacity 0.05s;
}

.hbt-on path {
  stroke-dashoffset: 0;
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .hbt-check,
  .hbt-check path {
    transition: none;
  }
}
</style>
