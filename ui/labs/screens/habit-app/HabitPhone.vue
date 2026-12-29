<script lang="ts">
type Tab = 'today' | 'streaks'
const TABS: { id: Tab, label: string, icon: string }[] = [
  { id: 'today', label: 'Today', icon: 'i-lucide-sun' },
  { id: 'streaks', label: 'Streaks', icon: 'i-lucide-flame' },
]
</script>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import { useLevel } from '../../../device'
import IPhoneMockup from '../../../untitledui/foundations/iphone-mockup/IPhoneMockup.vue'
import { FIRE_SUPPORT } from '../../effects/fire-embers/support'
import HabitToday from './HabitToday.vue'
import HabitStreaks from './HabitStreaks.vue'
import HabitAddSheet from './HabitAddSheet.vue'
import HabitDaySheet from './HabitDaySheet.vue'
import type { HabitDay } from './useHabitDay'

const props = withDefaults(defineProps<{
  day: HabitDay
  label: string
  /** Tab that is open at first */
  start?: Tab
  zoom?: number
}>(), {
  start: 'today',
  zoom: 1,
})

const level = useLevel(() => FIRE_SUPPORT)
const main = useTemplateRef<HTMLElement>('main')
const addButton = useTemplateRef<HTMLButtonElement>('addButton')

const tab = ref<Tab>(props.start)
const sheet = ref<'add' | 'day'>()

// The day sheet opens on the phone that logged the last habit, once the effect there has had its moment
let timer: ReturnType<typeof setTimeout> | undefined
function logged(pause: number) {
  clearTimeout(timer)
  if (!props.day.complete) return
  timer = setTimeout(() => {
    if (props.day.complete) sheet.value = 'day'
  }, pause)
}
onBeforeUnmount(() => clearTimeout(timer))

function open(id: Tab) {
  tab.value = id
  main.value?.scrollTo({ top: 0 })
}

async function closeSheet() {
  const from = sheet.value
  sheet.value = undefined
  await nextTick()
  if (from === 'add') addButton.value?.focus({ preventScroll: true })
  else main.value?.focus({ preventScroll: true })
}
</script>

<template>
  <section class="relative shrink-0" :aria-label="label" :style="{ width: `${434.7 * zoom}px`, height: `${886.1 * zoom}px` }">
    <div class="absolute top-0 left-0 h-[886.1px] w-[434.7px] origin-top-left" :style="{ transform: `scale(${zoom})` }">
      <div class="hbp-shadow absolute inset-1.5 rounded-[88px]" aria-hidden="true" />
      <div
        class="hbp-screen absolute top-[19.8px] left-[21.8px] isolate h-[844.5px] w-[390px] overflow-hidden rounded-[44px] text-default"
      >
        <div class="absolute inset-0" :inert="!!sheet">
          <main ref="main" tabindex="-1" class="hbp-main absolute inset-0 overflow-x-hidden overflow-y-auto px-4 pt-13 pb-25 outline-none">
            <HabitToday v-if="tab === 'today'" :day="day" @logged="logged" />
            <HabitStreaks v-else :day="day" @logged="logged" />
          </main>

          <nav class="hbp-bar absolute inset-x-0 bottom-0 z-20 grid h-21 grid-cols-3 px-6 pt-2" :class="level !== 'full' && 'hbp-plain'" aria-label="App">
            <button
              v-for="(t, i) in TABS"
              :key="t.id"
              type="button"
              class="hab-focus flex h-12 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl text-[11px]/3.5 font-medium transition-colors"
              :class="[tab === t.id ? 'text-highlighted' : 'text-muted hover:text-default', i ? 'order-3' : 'order-1']"
              :aria-current="tab === t.id ? 'page' : undefined"
              @click="open(t.id)"
            >
              <UIcon :name="t.icon" class="size-5.5" />
              {{ t.label }}
            </button>
            <button
              ref="addButton"
              type="button"
              class="hab-focus hab-press order-2 mt-0.5 grid h-11 w-15 cursor-pointer place-items-center justify-self-center rounded-full bg-inverted text-inverted"
              aria-label="Add a habit"
              @click="sheet = 'add'"
            >
              <UIcon name="i-lucide-plus" class="size-5.5" />
            </button>
          </nav>
        </div>

        <HabitAddSheet v-if="sheet === 'add'" :day="day" @close="closeSheet" />
        <HabitDaySheet v-if="sheet === 'day'" :day="day" @close="closeSheet" />
      </div>
      <IPhoneMockup class="pointer-events-none absolute inset-0 w-full" style="--uim-screen: transparent" aria-hidden="true" />
    </div>
  </section>
</template>

<style>
.hbp-shadow {
  box-shadow: 0 2px 6px rgb(0 0 0 / 0.08), 0 24px 44px -20px rgb(0 0 0 / 0.32);
}

.hbp-screen {
  background: var(--hab-app);
  --icon-stroke: 1.75;
}

.hbp-main {
  scrollbar-width: none;
}

.hbp-main::-webkit-scrollbar {
  display: none;
}

.hbp-bar {
  background: color-mix(in oklab, var(--hab-app) 82%, transparent);
  box-shadow: 0 -1px 0 var(--hab-line);
  backdrop-filter: blur(18px);
}

.hbp-plain {
  background: color-mix(in oklab, var(--hab-app) 96%, transparent);
  backdrop-filter: none;
}
</style>
