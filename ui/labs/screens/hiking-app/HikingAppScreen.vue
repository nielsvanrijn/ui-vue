<script lang="ts">
export type HikingStage = 'explore' | 'hike' | 'summit'
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import HikeExplore from './HikeExplore.vue'
import HikeLockScreen from './HikeLockScreen.vue'
import HikeLogbook from './HikeLogbook.vue'
import HikePhone from './HikePhone.vue'
import HikeSaved from './HikeSaved.vue'
import HikeTrail from './HikeTrail.vue'
import { climbOf, clock, kilometres, logged, trailOf, type LoggedHike } from './hikeData'
import { useHike } from './useHike'

/** Where the hiker is; set it to jump there */
const stage = defineModel<HikingStage>('stage', { default: 'explore' })
/** Id of the chosen trail */
const chosen = defineModel<string>('trail', { default: 'corno-alto' })

type Tab = 'explore' | 'saved' | 'logbook'
const TABS: { value: Tab, label: string, icon: string }[] = [
  { value: 'explore', label: 'Explore', icon: 'i-lucide-map' },
  { value: 'saved', label: 'Saved', icon: 'i-lucide-bookmark' },
  { value: 'logbook', label: 'Logbook', icon: 'i-lucide-book-open' },
]
const tab = ref<Tab>('explore')
const saved = ref(['cima-bianca'])
const hikes = ref<LoggedHike[]>([...logged])
const fresh = ref<string>()

const root = useTemplateRef<HTMLElement>('root')
const { trail, part, reached, paused, minutes, elevation, atTop, start, pause, stop } = useHike(root)

/** The clock runs on after a hike, also when that is saved */
const passed = ref(0)
const time = computed(() => clock(trail.value ? passed.value + minutes.value : passed.value))

const ARRIVED = { id: 'arrived', icon: 'i-lucide-map-pin', title: 'Mika', text: 'Parked at Valdora', time: '8:04' }
const notes = ref([ARRIVED])
const greeted = ref(false)
let count = 0

function begin(from = 0) {
  tab.value = 'explore'
  greeted.value = false
  passed.value = 0
  notes.value = []
  start(trailOf(chosen.value), from)
  stage.value = 'hike'
}

function greet() {
  greeted.value = true
  notes.value = [{ id: `note-${++count}`, icon: 'i-lucide-message-circle', title: 'Mika', text: 'Made it! Put the kettle on.', time: time.value }]
}

/** Puts the hike in the logbook, whole or as far as it went */
function finish() {
  const t = trail.value!
  const id = `hike-${++count}`
  const [km, spent] = [t.km * part.value, minutes.value]
  hikes.value = [{ id, trail: t.name, date: 'Today', km, climb: atTop.value ? climbOf(t) : Math.max(0, elevation.value - t.start), minutes: spent }, ...hikes.value]
  fresh.value = id
  notes.value = [{ id: `note-${++count}`, icon: 'i-lucide-flag', title: atTop.value ? `Mika reached ${t.name}` : 'Mika is heading back', text: `${kilometres(km)} km walked`, time: time.value }]
  passed.value = spent
  stop()
  tab.value = 'logbook'
  stage.value = 'explore'
  // The pressed button is gone
  nextTick(() => root.value?.querySelector<HTMLElement>('.hks-tab[aria-current]')?.focus({ preventScroll: true }))
}

function toggleSaved(id: string) {
  saved.value = saved.value.includes(id) ? saved.value.filter(s => s !== id) : [...saved.value, id]
}

function open(id: string) {
  chosen.value = id
  tab.value = 'explore'
}

watch(atTop, on => on && (stage.value = 'summit'))
watch(stage, (to) => {
  if (to === 'explore' && trail.value) {
    stop()
    passed.value = 0
    notes.value = [ARRIVED]
  }
  else if (to === 'hike' && (!trail.value || atTop.value)) begin()
  // The last stretch, so the arrival is part of it
  else if (to === 'summit' && !atTop.value) begin(0.95)
})

// Two phones side by side; a narrow screen only has room for the app itself
const size = ref({ w: 1440, h: 848 })
const scale = computed(() => Math.min(1.1, size.value.h / 888, size.value.w / 442))
const wide = computed(() => size.value.w > 860 * scale.value)
let sizes: ResizeObserver | undefined
onMounted(() => {
  sizes = new ResizeObserver(() => {
    if (root.value) size.value = { w: root.value.clientWidth, h: root.value.clientHeight }
  })
  sizes.observe(root.value!)
  if (stage.value !== 'explore') begin(stage.value === 'summit' ? 0.95 : 0)
})
onBeforeUnmount(() => sizes?.disconnect())
</script>

<template>
  <div ref="root" class="hks relative size-full overflow-hidden">
    <div class="absolute top-1/2 left-1/2 flex w-max items-center gap-20" :style="{ transform: `translate(-50%, -50%) scale(${scale})` }">
      <HikePhone :time="time" label="Hiking app">
        <div class="hks-app absolute inset-0 overflow-hidden">
          <Transition name="hks-dive">
            <HikeTrail
              v-if="trail"
              key="trail"
              :trail="trail"
              :part="part"
              :reached="reached"
              :elevation="elevation"
              :paused="paused"
              :at-top="atTop"
              :greeted="greeted"
              @pause="pause"
              @end="finish"
              @save="finish"
              @greet="greet"
            />
            <HikeExplore v-else-if="tab === 'explore'" key="explore" v-model="chosen" :saved="saved" @start="begin()" @save="toggleSaved" />
            <HikeSaved v-else-if="tab === 'saved'" key="saved" :saved="saved" @open="open" @remove="toggleSaved" />
            <HikeLogbook v-else key="logbook" :hikes="hikes" :fresh="fresh" />
          </Transition>

          <Transition name="hks-tabs">
            <nav v-if="!trail" class="hks-tabs absolute inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-default bg-default px-4 pt-2 pb-6" aria-label="Main">
              <button v-for="t in TABS" :key="t.value" type="button" class="hks-tab" :aria-current="tab === t.value ? 'page' : undefined" @click="tab = t.value">
                <UIcon :name="t.icon" class="size-6" />
                {{ t.label }}
              </button>
            </nav>
          </Transition>
        </div>
      </HikePhone>

      <figure v-if="wide" class="relative h-[682px] w-[334px]">
        <HikePhone :time="time" label="Noor’s phone" dark class="origin-top-left scale-80">
          <HikeLockScreen :time="time" :trail="trail" :part="part" :reached="reached" :elevation="elevation" :paused="paused" :at-top="atTop" :notes="notes" />
        </HikePhone>
        <figcaption class="absolute top-full w-full pt-5 text-center text-sm/5 text-muted">Noor follows along from home</figcaption>
      </figure>
    </div>
  </div>
</template>

<style>
.hks {
  --hk-route: #e2461b;
  --hk-ink: #66734a;
  --hk-high: rgb(214 164 72 / 0.42);
  --hk-map: color-mix(in oklab, var(--ui-bg), #7d8f4e 13%);
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-elevated) 70%);
}
.dark .hks,
.hks .dark {
  --hk-route: #f5633a;
  --hk-ink: #a9b88c;
  --hk-high: rgb(206 158 82 / 0.26);
  --hk-map: color-mix(in oklab, var(--ui-bg), #62753f 16%);
}
.dark .hks { background: color-mix(in oklab, var(--ui-bg), #000 25%); }

.hks-app { background: var(--hk-map); }
/* Keeps the status bar readable over the contours */
.hke::after,
.hkw::after {
  content: "";
  position: absolute;
  inset: 0 0 auto;
  height: 52px;
  background: linear-gradient(var(--hk-map) 45%, transparent);
  pointer-events: none;
}

.hks-main, .hks-soft {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: 18px;
  font-size: 17px;
  font-weight: 600;
  cursor: pointer;
  transition: scale 0.2s cubic-bezier(0.2, 0.8, 0.2, 1), background-color 0.15s;
}
.hks-main { color: var(--ui-text-inverted); background: var(--ui-bg-inverted); }
.hks-main:hover { background: color-mix(in oklab, var(--ui-bg-inverted), var(--ui-bg) 12%); }
.hks-soft { color: var(--ui-text-highlighted); background: var(--ui-bg-elevated); }
.hks-soft:hover { background: var(--ui-bg-accented); }
.hks-soft:disabled { color: var(--ui-text-muted); background: var(--ui-bg-elevated); cursor: default; }
.hks-main:active, .hks-soft:active:not(:disabled), .hks-round:active { scale: 0.97; }

.hks-round {
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: var(--ui-text-highlighted);
  cursor: pointer;
  transition: background-color 0.15s, scale 0.2s;
}
.hks-round:hover { background: var(--ui-bg-elevated); }

.hks-row { box-shadow: inset 0 0 0 1px var(--ui-border); cursor: pointer; transition: background-color 0.15s; }
.hks-row:hover { background: var(--ui-bg-muted); }

.hks-tab {
  display: grid;
  justify-items: center;
  gap: 2px;
  padding-block: 4px;
  border-radius: 12px;
  color: var(--ui-text-muted);
  font-size: 11px;
  font-weight: 500;
  line-height: 14px;
  cursor: pointer;
}
.hks-tab[aria-current] { color: var(--ui-text-highlighted); }

:is(.hks-main, .hks-soft, .hks-round, .hks-row, .hks-tab):focus-visible { outline: 2px solid var(--ui-text-highlighted); outline-offset: 2px; }

.hks-stats dt { color: var(--ui-text-muted); font-size: 13px; line-height: 16px; }
.hks-stats dd { margin-top: 3px; color: var(--ui-text-highlighted); font-size: 17px; font-weight: 600; line-height: 22px; font-variant-numeric: tabular-nums; }

.hks-swap-enter-active, .hks-swap-leave-active { transition: opacity 0.25s, translate 0.45s cubic-bezier(0.2, 0.9, 0.2, 1); }
.hks-swap-enter-from { opacity: 0; translate: 0 10px; }
.hks-swap-leave-to { opacity: 0; translate: 0 -10px; }

.hks-tabs-enter-active, .hks-tabs-leave-active { transition: translate 0.45s cubic-bezier(0.3, 0.7, 0.2, 1); }
.hks-tabs-enter-from, .hks-tabs-leave-to { translate: 0 100%; }

/* Setting out dives into the valley map; the hike's own map opens up from there */
.hks-dive-leave-active { transition: opacity 0.2s; pointer-events: none; }
.hks-dive-leave-active.hke { z-index: 1; transition: opacity 0.45s 0.25s; }
.hks-dive-leave-active .hke-map { transition: scale 0.75s cubic-bezier(0.5, 0, 0.3, 1); }
.hks-dive-leave-active .hke-sheet { transition: translate 0.45s cubic-bezier(0.4, 0, 0.7, 0.4); }
.hks-dive-leave-active :is(.hke-title, .hke-map svg, .hke-pin, .hke-start) { transition: opacity 0.25s; }
.hks-dive-leave-to { opacity: 0; }
.hks-dive-leave-to .hke-map { scale: 1.9; }
.hks-dive-leave-to .hke-sheet { translate: 0 100%; }
.hks-dive-leave-to :is(.hke-title, .hke-map svg, .hke-pin, .hke-start) { opacity: 0; }

.hks-dive-enter-active { transition: opacity 0.3s; }
.hks-dive-enter-active.hkw { transition: opacity 0.3s, visibility 1.2s; }
.hks-dive-enter-active .hkw-map { transition: scale 0.9s 0.2s cubic-bezier(0.2, 0.7, 0.2, 1); }
.hks-dive-enter-active .hkw-over { transition: opacity 0.4s 0.5s; }
.hks-dive-enter-active .hkw-cue, .hks-dive-enter-active .hkw-panel { transition: translate 0.6s 0.5s cubic-bezier(0.2, 0.9, 0.2, 1); }
.hks-dive-enter-from:not(.hkw) { opacity: 0; }
.hks-dive-enter-from .hkw-map { scale: 1.12; }
.hks-dive-enter-from .hkw-over { opacity: 0; }
.hks-dive-enter-from .hkw-cue { translate: 0 -160px; }
.hks-dive-enter-from .hkw-panel { translate: 0 110%; }

@media (prefers-reduced-motion: reduce) {
  .hks-swap-enter-from, .hks-swap-leave-to { translate: none; }
  .hks-dive-leave-to .hke-map, .hks-dive-enter-from .hkw-map { scale: 1; }
}
</style>
