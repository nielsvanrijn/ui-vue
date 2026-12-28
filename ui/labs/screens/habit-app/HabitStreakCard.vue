<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue'
import FireEmbers from '../../effects/fire-embers/FireEmbers.vue'
import { daysOf } from './useHabitDay'
import type { HabitItem } from './data'

const props = defineProps<{ habit: HabitItem }>()
const emit = defineEmits<{ toggle: [] }>()

const fire = useTemplateRef<InstanceType<typeof FireEmbers>>('fire')

const days = computed(() => daysOf(props.habit))
const line = computed(() => {
  if (!props.habit.done) return `Log today to make it ${props.habit.streak + 1}`
  return days.value < props.habit.best ? `Your best is ${props.habit.best}` : 'Your best so far'
})

async function toggle() {
  const on = !props.habit.done
  emit('toggle')
  await nextTick()
  if (!on) return fire.value?.trigger(undefined, { preset: 'douse', intensity: 0.8 })
  fire.value?.trigger(undefined, { preset: 'flare', intensity: 0.9 })
  fire.value?.trigger(undefined, { preset: 'blaze', intensity: 1.3 })
}
</script>

<template>
  <FireEmbers ref="fire" :smoulder="habit.done ? 0.2 : 0" :spread="48" class="w-full">
    <section class="hbs relative isolate flex h-29 w-full items-center gap-4 overflow-hidden rounded-[28px] pr-4 pl-5" :class="habit.done && 'hbs-lit'" :aria-label="`${habit.name} streak`">
      <p class="hbs-count relative text-[56px]/14 font-semibold tracking-[-0.045em] tabular-nums">
        <Transition name="hab-roll">
          <span :key="days" class="block">{{ days }}</span>
        </Transition>
        <span class="sr-only"> days in a row</span>
      </p>
      <div class="min-w-0 flex-1">
        <h3 class="hbs-name truncate text-[15px]/5 font-semibold">
          {{ habit.name }}
        </h3>
        <p class="hbs-line mt-0.5 text-[13px]/4.5 text-pretty">
          {{ line }}
        </p>
      </div>
      <button
        type="button"
        class="hbs-log hab-press flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-5 text-[15px] font-medium"
        :class="habit.done && 'pr-4.5 pl-3.5'"
        :aria-pressed="habit.done"
        :aria-label="`Log ${habit.name} for today`"
        @click="toggle"
      >
        <UIcon v-if="habit.done" name="i-lucide-check" class="size-4.5" />
        {{ habit.done ? 'Logged' : 'Log' }}
      </button>
    </section>
  </FireEmbers>
</template>

<style>
.hbs {
  color: var(--ui-text-muted);
  background: var(--hab-card);
  box-shadow: inset 0 0 0 1px var(--hab-line);
  transition: color 0.4s;
}

/* The heat soaks in from the top edge, where the fire is */
.hbs::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(to bottom, #c9460f, #a8380c 45%, #7a260a);
  opacity: 0;
  transition: opacity 0.6s;
}

.hbs-lit::before {
  opacity: 1;
}

.hbs-lit {
  color: rgb(255 255 255 / 0.88);
}

.hbs-count,
.hbs-name {
  color: var(--ui-text-highlighted);
  transition: color 0.4s;
}

.hbs-lit .hbs-count,
.hbs-lit .hbs-name {
  color: #fff;
}

.hbs-log {
  color: var(--ui-bg);
  background: var(--ui-bg-inverted);
}

.hbs-log:focus-visible {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 2px;
}

.hbs-lit .hbs-log {
  color: #fff;
  background: rgb(255 255 255 / 0.18);
}

.hbs-lit .hbs-log:hover {
  background: rgb(255 255 255 / 0.26);
}

.hbs-lit .hbs-log:focus-visible {
  outline-color: #fff;
}

@media (prefers-reduced-motion: reduce) {
  .hbs,
  .hbs::before,
  .hbs-count,
  .hbs-name {
    transition: none;
  }
}
</style>
