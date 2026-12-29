<script lang="ts">
/** Height in px of a pillar: at least, and at FULL days */
const LOW = 60
const HIGH = 212
const FULL = 42
const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
</script>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import FireEmbers, { type FireSpot } from '../../effects/fire-embers/FireEmbers.vue'
import { CALENDAR, TODAY, type HabitItem } from './data'
import { daysOf, plural, type HabitDay } from './useHabitDay'

const props = defineProps<{ day: HabitDay }>()
const emit = defineEmits<{ logged: [pause: number] }>()

const picked = ref('run')
const habit = computed<HabitItem>(() => props.day.habits.find(h => h.id === picked.value) ?? props.day.habits[0]!)
const lit = computed(() => props.day.habits.filter(h => h.done).length)

const height = (h: HabitItem) => Math.round(LOW + (HIGH - LOW) * Math.sqrt(Math.min(1, daysOf(h) / FULL)))

const fire = useTemplateRef<InstanceType<typeof FireEmbers>>('fire')
const pillars = new Map<string, HTMLElement>()
function setPillar(id: string, el: unknown) {
  if (el instanceof HTMLElement) pillars.set(id, el)
  else pillars.delete(id)
}
// One canvas for the whole row, with air for each pillar
const spots = computed<FireSpot[]>(() => props.day.habits.map(h => ({
  target: () => pillars.get(h.id),
  room: () => pillars.get(h.id)?.closest('button'),
  smoulder: h.done ? 0.42 : 0,
})))

async function log() {
  const { id, done } = habit.value
  props.day.toggle(id)
  emit('logged', 1700)
  await nextTick()
  const target = pillars.get(id)
  if (!target) return
  const box = target.getBoundingClientRect()
  const top = { x: box.left + box.width / 2, y: box.top }
  if (done) return fire.value?.trigger(top, { target, preset: 'douse', intensity: 0.7 })
  fire.value?.trigger(top, { target, preset: 'ignite', intensity: 1.1 })
  fire.value?.trigger(top, { target, preset: 'blaze', intensity: 1.5 })
}

/** Arrow keys walk along the pillars, as in a radio group */
function onKey(e: KeyboardEvent) {
  const list = props.day.habits
  const i = list.findIndex(h => h.id === habit.value.id)
  const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: list.length - 1 }[e.key]
  if (to === undefined) return
  e.preventDefault()
  const next = list[(to + list.length) % list.length]!
  picked.value = next.id
  const group = e.currentTarget as HTMLElement
  void nextTick(() => group.querySelector<HTMLElement>('[aria-checked="true"]')?.focus())
}

/** Runs of done days, joined into one band per week */
const cells = computed(() => {
  const on = CALENDAR.map((_, i) => {
    const ago = TODAY.index - i
    if (ago < 0) return false
    return ago ? !habit.value.missed.includes(ago) : habit.value.done
  })
  return CALENDAR.map((date, i) => ({
    date,
    on: on[i]!,
    today: i === TODAY.index,
    later: i > TODAY.index,
    from: !(i % 7 && on[i - 1]),
    to: !((i + 1) % 7 && on[i + 1]),
  }))
})
</script>

<template>
  <div>
    <header class="flex items-baseline justify-between px-1">
      <h2 class="text-[30px]/9 font-semibold tracking-tight text-highlighted">
        Streaks
      </h2>
      <p class="text-[15px]/5 text-muted tabular-nums" aria-live="polite">
        {{ lit }} of {{ day.habits.length }} lit today
      </p>
    </header>

    <FireEmbers ref="fire" :spots="spots" :spread="28" class="mt-2 w-full">
      <div role="radiogroup" aria-label="Habit" class="flex h-74 w-full items-end gap-2" @keydown="onKey">
        <button
          v-for="h in day.habits"
          :key="h.id"
          type="button"
          role="radio"
          class="hbk-pick min-w-0 flex-1 cursor-pointer outline-none"
          :class="h.done && 'hbk-lit'"
          :aria-checked="h.id === habit.id"
          :aria-label="`${h.name}, ${plural(daysOf(h), 'day')}${h.done ? ', lit today' : ''}`"
          :tabindex="h.id === habit.id ? 0 : -1"
          @click="picked = h.id"
        >
          <span :ref="(el: unknown) => setPillar(h.id, el)" class="hbk-pillar relative isolate flex w-full flex-col items-center justify-between rounded-[20px] pt-3 pb-4" :style="{ height: `${height(h)}px` }">
            <span class="hbk-count relative text-[26px]/8 font-semibold tracking-tight tabular-nums">
              <Transition name="hab-roll">
                <span :key="daysOf(h)" class="block">{{ daysOf(h) }}</span>
              </Transition>
            </span>
            <UIcon v-if="height(h) > 92" :name="h.icon" class="size-5" />
          </span>
          <span class="hbk-name mt-2 flex h-7 items-center justify-center truncate rounded-full text-[13px]/4 font-medium">{{ h.short }}</span>
        </button>
      </div>
    </FireEmbers>

    <section class="hbk-card mt-4 rounded-[28px] p-4" :aria-label="habit.name">
      <div class="flex items-center justify-between gap-3 pl-1">
        <div class="min-w-0">
          <h3 class="truncate text-[15px]/5 font-semibold text-highlighted">
            {{ habit.name }}
          </h3>
          <p class="mt-0.5 text-[13px]/4.5 text-muted tabular-nums">
            {{ habit.best ? `Best streak ${plural(Math.max(habit.best, daysOf(habit)), 'day')}` : 'Starts today' }}
          </p>
        </div>
        <button
          type="button"
          class="hbk-log hab-focus hab-press flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-5 text-[15px] font-medium"
          :class="habit.done ? 'bg-elevated pr-4.5 pl-3.5 text-highlighted' : 'bg-inverted text-inverted'"
          :aria-pressed="habit.done"
          :aria-label="`Log ${habit.name} for today`"
          @click="log"
        >
          <UIcon v-if="habit.done" name="i-lucide-check" class="size-4.5" />
          {{ habit.done ? 'Logged' : 'Log today' }}
        </button>
      </div>

      <div class="mt-4" role="img" :aria-label="`Last five weeks: done on ${cells.filter(c => c.on).length} of ${TODAY.index + 1} days`">
        <div class="grid grid-cols-7 text-center text-xs/4 text-muted">
          <span v-for="(l, i) in LETTERS" :key="i">{{ l }}</span>
        </div>
        <div class="mt-1.5 grid grid-cols-7 gap-y-1.5 text-center text-[13px]/8 tabular-nums">
          <span
            v-for="(c, i) in cells"
            :key="i"
            class="hbk-day relative h-8"
            :class="{ 'hbk-on': c.on, 'hbk-from': c.from, 'hbk-to': c.to, 'hbk-today': c.today, 'text-dimmed': c.later, 'text-muted': !c.on && !c.later }"
          >{{ c.date }}</span>
        </div>
      </div>
    </section>
  </div>
</template>

<style>
.hbk-pillar {
  overflow: hidden;
  color: var(--ui-text-muted);
  background: color-mix(in oklab, var(--hab-app), var(--ui-text-highlighted) 8%);
  transition: height 0.55s cubic-bezier(0.3, 1.35, 0.5, 1), color 0.4s;
}

.hbk-pillar::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(to bottom, #d9531a, #a8380c 55%, #6d2209);
  opacity: 0;
  transition: opacity 0.6s;
}

.hbk-lit .hbk-pillar {
  color: rgb(255 255 255 / 0.85);
}

.hbk-lit .hbk-pillar::before {
  opacity: 1;
}

.hbk-count {
  color: var(--ui-text-highlighted);
}

.hbk-lit .hbk-count {
  color: #fff;
}

.hbk-name {
  color: var(--ui-text-muted);
  transition: background-color 0.2s, color 0.2s;
}

.hbk-pick:hover .hbk-name {
  color: var(--ui-text-highlighted);
}

.hbk-pick[aria-checked="true"] .hbk-name {
  color: var(--ui-text-highlighted);
  background: color-mix(in oklab, var(--hab-app), var(--ui-text-highlighted) 8%);
}

.hbk-pick:focus-visible .hbk-name {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 2px;
}

.hbk-card {
  background: var(--hab-card);
  box-shadow: inset 0 0 0 1px var(--hab-line);
}

.hbk-day {
  isolation: isolate;
}

.hbk-day::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--hab-fire-soft);
  opacity: 0;
  scale: 0 1;
  transform-origin: left;
  transition: scale 0.45s cubic-bezier(0.2, 0.9, 0.3, 1), opacity 0.15s;
}

.hbk-on {
  color: var(--ui-text-highlighted);
}

.hbk-on::before {
  opacity: 1;
  scale: 1;
}

/* Joined cells overlap a little, so no seam shows between them */
.hbk-on:not(.hbk-to)::before {
  right: -1px;
}

.hbk-from::before {
  border-top-left-radius: 16px;
  border-bottom-left-radius: 16px;
}

.hbk-to::before {
  border-top-right-radius: 16px;
  border-bottom-right-radius: 16px;
}

.hbk-today {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}

.hbk-today.hbk-on {
  color: #fff;
}

.hbk-today::before {
  background: linear-gradient(to right, var(--hab-fire-soft), var(--hab-fire) 45%);
}

.hbk-today:not(.hbk-on)::after {
  content: "";
  position: absolute;
  inset: 0 calc(50% - 16px);
  border-radius: 16px;
  box-shadow: inset 0 0 0 1.75px var(--ui-border-accented);
}

@media (prefers-reduced-motion: reduce) {
  .hbk-pillar,
  .hbk-pillar::before,
  .hbk-day::before {
    transition: none;
  }
}
</style>
