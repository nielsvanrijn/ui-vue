<script lang="ts">
export interface Habit {
  id: string | number
  name: string
  icon: string
  /** Days in a row, today included once done */
  streak: number
  done: boolean
  /** Any CSS colour for this torch; defaults to a fire palette */
  color?: string
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount } from 'vue'
import FireEmbers from '../../effects/fire-embers/FireEmbers.vue'

const props = withDefaults(defineProps<{
  title?: string
  /** Streak at which a pillar has its full height and burns hardest */
  goal?: number
  /** Height in px of a pillar at the goal */
  height?: number
  disabled?: boolean
}>(), {
  title: 'Today',
  goal: 30,
  height: 156,
  disabled: false,
})

const habits = defineModel<Habit[]>({ required: true })

const emit = defineEmits<{
  toggle: [habit: Habit]
  /** Every habit is done for today */
  complete: []
}>()

defineSlots<{
  header?: (props: { lit: number, total: number }) => unknown
}>()

const BASE = 52
const lit = computed(() => habits.value.filter(h => h.done).length)
const allLit = computed(() => habits.value.length > 0 && lit.value === habits.value.length)
const summary = computed(() => {
  const left = habits.value.length - lit.value
  return allLit.value ? 'Every torch is lit' : `${left} still to light`
})

const grown = (h: Habit) => Math.sqrt(Math.min(1, h.streak / props.goal))
const pillar = (h: Habit) => Math.round(BASE + (props.height - BASE) * grown(h))
// Flames mean done; a streak that still waits for today only glimmers
const smoulder = (h: Habit) => !h.streak ? 0 : h.done ? 0.55 + 0.45 * grown(h) : 0.3

const fires = new Map<Habit['id'], InstanceType<typeof FireEmbers>>()
function setFire(id: Habit['id'], el: unknown) {
  if (el) fires.set(id, el as InstanceType<typeof FireEmbers>)
  else fires.delete(id)
}

let timers: ReturnType<typeof setTimeout>[] = []
function clearTimers() {
  timers.forEach(clearTimeout)
  timers = []
}
onBeforeUnmount(clearTimers)

function toggle(habit: Habit) {
  if (props.disabled) return
  const done = !habit.done
  const updated = { ...habit, done, streak: Math.max(0, habit.streak + (done ? 1 : -1)) }
  habits.value = habits.value.map(h => h.id === habit.id ? updated : h)
  emit('toggle', updated)
  clearTimers()
  const fire = fires.get(habit.id)
  if (!done) return fire?.trigger(undefined, { preset: 'douse', intensity: 0.8 })
  fire?.trigger(undefined, { preset: 'flare', intensity: 0.8 })
  fire?.trigger(undefined, { preset: 'blaze', intensity: 1.2 })
  if (habits.value.some(h => h.id !== habit.id && !h.done)) return
  // The last torch sets off a wave along the whole row
  habits.value.forEach((h, i) => timers.push(setTimeout(() => {
    fires.get(h.id)?.trigger(undefined, { preset: 'ignite', intensity: 1.7 })
    fires.get(h.id)?.trigger(undefined, { preset: 'blaze', intensity: 1.7 })
  }, 420 + i * 130)))
  emit('complete')
}
</script>

<template>
  <section class="htb w-full max-w-88 rounded-2xl border border-default p-5" :aria-label="title">
    <slot name="header" :lit="lit" :total="habits.length">
      <div class="flex items-start justify-between gap-4">
        <div>
          <h3 class="text-base/6 font-semibold text-highlighted">
            {{ title }}
          </h3>
          <p class="text-sm text-muted" aria-live="polite">
            {{ summary }}
          </p>
        </div>
        <span class="text-sm/6 font-medium text-highlighted tabular-nums" aria-hidden="true">{{ lit }}<span class="text-dimmed">/{{ habits.length }}</span></span>
      </div>
    </slot>

    <ul class="mt-4 flex justify-between">
      <li v-for="habit in habits" :key="habit.id" class="flex w-1/4 justify-center">
        <FireEmbers
          :ref="(el: unknown) => setFire(habit.id, el)"
          :smoulder="smoulder(habit)"
          :color="habit.color"
          :disabled="disabled"
          :spread="26"
          target=".htb-pillar"
        >
          <button
            type="button"
            class="htb-torch group flex w-14 flex-col items-center outline-none"
            :class="{ 'htb-lit': habit.done, 'htb-alive': !habit.done && habit.streak > 0 }"
            :style="{ '--htb-hue': habit.color ?? '#f97316' }"
            :aria-pressed="habit.done"
            :aria-label="`${habit.name}, ${habit.streak}-day streak`"
            :disabled="disabled"
            @click="toggle(habit)"
          >
            <span class="flex items-end" :style="{ height: `${height + 58}px` }">
              <span class="htb-pillar relative flex w-13 flex-col items-center justify-between rounded-xl pt-2.5 pb-3" :style="{ height: `${pillar(habit)}px` }">
                <span class="htb-count text-lg/5 font-semibold tracking-tight tabular-nums">{{ habit.streak }}</span>
                <UIcon v-if="pillar(habit) > 72" :name="habit.icon" class="htb-icon size-4.5" />
              </span>
            </span>
            <span class="mt-2.5 max-w-full truncate text-xs/4 transition-colors" :class="habit.done ? 'font-medium text-highlighted' : 'text-muted group-hover:text-default'">{{ habit.name }}</span>
          </button>
        </FireEmbers>
      </li>
    </ul>
  </section>
</template>

<style>
.htb {
  --htb-mid: 16%;
  --htb-low: 34%;
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.05), 0 12px 32px -16px rgb(0 0 0 / 0.18);
}

.dark .htb {
  --htb-mid: 38%;
  --htb-low: 62%;
}

.htb-torch {
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.htb-torch:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.htb-pillar {
  isolation: isolate;
  overflow: hidden;
  color: var(--ui-text-muted);
  background: var(--ui-bg-elevated);
  box-shadow: inset 0 0 0 1px var(--ui-border);
  transition: height 0.55s cubic-bezier(0.3, 1.35, 0.5, 1), color 0.4s, box-shadow 0.4s;
}

/* The heat soaks into the pillar from the top */
.htb-pillar::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(to bottom, color-mix(in oklab, var(--htb-hue), #fff 8%), color-mix(in oklab, var(--htb-hue), #18181b var(--htb-mid)) 60%, color-mix(in oklab, var(--htb-hue), #18181b var(--htb-low)));
  opacity: 0;
  transition: opacity 0.6s;
}

.htb-lit .htb-pillar {
  color: #fff;
  box-shadow: inset 0 0 0 1px transparent;
}

.htb-alive .htb-pillar::before {
  opacity: 0.14;
}

.htb-lit .htb-pillar::before {
  opacity: 1;
}

.htb-count {
  color: var(--ui-text-highlighted);
}

.htb-lit .htb-count {
  color: #fff;
}

.htb-icon {
  opacity: 0.8;
}

.htb-torch:not(:disabled):hover .htb-pillar {
  box-shadow: inset 0 0 0 1px var(--ui-border-accented);
}

.htb-lit:not(:disabled):hover .htb-pillar {
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.25);
}

.htb-torch:focus-visible .htb-pillar {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 3px;
}

.htb-torch:not(:disabled):active .htb-pillar {
  scale: 0.97;
}

@media (prefers-reduced-motion: reduce) {
  .htb-pillar,
  .htb-pillar::before {
    transition: none;
  }
}
</style>
