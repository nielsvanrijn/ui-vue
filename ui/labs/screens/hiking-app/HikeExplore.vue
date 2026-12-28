<script setup lang="ts">
import { computed, useId } from 'vue'
import HikeProfile from './HikeProfile.vue'
import HikeTerrain from './HikeTerrain.vue'
import { climbOf, duration, kilometres, metres, TITLE, trailOf, trails, VALLEY } from './hikeData'
import { createRoute } from './hikeRoute'

const props = defineProps<{ saved: string[] }>()
const chosen = defineModel<string>({ required: true })
const emit = defineEmits<{ start: [], save: [id: string] }>()

const id = useId()
const trail = computed(() => trailOf(chosen.value))
const isSaved = computed(() => props.saved.includes(chosen.value))
const peaks = computed(() => [{ id: trail.value.id, ...trail.value.pin, size: 44 }])

/** From the car park to the pin, winding a little; it comes in from the side, clear of the height below the pin */
const way = computed(() => {
  const { start } = VALLEY
  const { x, y } = trail.value.pin
  const [ax, ay] = [x - 58, y + 14]
  const [dx, dy] = [ax - start.x, ay - start.y]
  const bend = (along: number, aside: number): [number, number] => [start.x + dx * along - dy * aside, start.y + dy * along + dx * aside]
  return createRoute([[start.x, start.y], bend(0.33, 0.04), bend(0.7, 0.16), [ax, ay], [x, y]]).path
})
</script>

<template>
  <div class="hke absolute inset-0">
    <div class="hke-map absolute inset-0" :style="{ transformOrigin: `${trail.pin.x}px ${trail.pin.y}px` }">
      <HikeTerrain :width="VALLEY.w" :height="VALLEY.h" :seed="VALLEY.seed" :density="VALLEY.density" :peaks="peaks" :clear="TITLE">
        <svg class="pointer-events-none absolute inset-0 size-full" fill="none" stroke-linecap="round" aria-hidden="true">
          <Transition name="hke-way">
            <g :key="trail.id">
              <mask :id="`${id}-${trail.id}`" maskUnits="userSpaceOnUse" x="0" y="0" :width="VALLEY.w" :height="VALLEY.h">
                <path :d="way" class="hke-draw" pathLength="1" stroke="#fff" stroke-width="12" />
              </mask>
              <g :mask="`url(#${id}-${trail.id})`">
                <path :d="way" stroke="var(--hk-map)" stroke-width="7" />
                <path :d="way" stroke="var(--hk-route)" stroke-width="3" stroke-dasharray="0.5 6.5" />
              </g>
            </g>
          </Transition>
        </svg>

        <span class="hke-start absolute grid size-6 -translate-1/2 place-items-center rounded-full text-xs font-semibold" :style="{ left: `${VALLEY.start.x}px`, top: `${VALLEY.start.y}px` }" role="img" aria-label="Car park">P</span>

        <fieldset>
          <legend class="sr-only">Trails in the valley</legend>
          <label v-for="t in trails" :key="t.id" class="hke-pin absolute grid size-11 -translate-1/2 cursor-pointer place-items-center rounded-full" :style="{ left: `${t.pin.x}px`, top: `${t.pin.y}px` }">
            <input v-model="chosen" type="radio" class="sr-only" :name="`${id}-trail`" :value="t.id">
            <span class="hke-dot grid size-11 place-items-center rounded-full"><UIcon :name="t.icon" class="size-5" /></span>
            <span class="hke-name absolute bottom-full left-1/2 text-[13px]/5 font-semibold whitespace-nowrap">{{ t.name }}</span>
          </label>
        </fieldset>
      </HikeTerrain>
    </div>

    <header class="hke-title absolute top-[58px] left-5">
      <h1 class="text-[28px]/9 font-semibold tracking-tight text-highlighted">Valdora</h1>
      <p class="text-[15px]/5 text-toned">14°, dry until four</p>
    </header>

    <section class="hke-sheet absolute inset-x-0 bottom-0 rounded-t-[28px] bg-default px-5 pt-5 pb-24" :aria-label="trail.name">
      <div class="flex items-start gap-3">
        <div class="grid min-w-0 flex-1">
          <Transition name="hks-swap">
            <div :key="trail.id" class="col-start-1 row-start-1 min-w-0">
              <h2 class="text-[22px]/7 font-semibold tracking-tight text-highlighted">{{ trail.name }}</h2>
              <p class="truncate text-[15px]/5.5 text-muted">{{ trail.note }}</p>
            </div>
          </Transition>
        </div>
        <button type="button" class="hks-round -mt-1 -mr-1 size-11 shrink-0" :aria-pressed="isSaved" :aria-label="`Save ${trail.name} for later`" @click="emit('save', trail.id)">
          <UIcon name="i-lucide-bookmark" class="size-5" :class="{ 'hke-kept': isSaved }" />
        </button>
      </div>

      <HikeProfile :trail="trail" stops class="mt-3 h-20" />

      <dl class="hks-stats mt-4 grid grid-cols-3">
        <div><dt>To the top</dt><dd>{{ duration(trail.minutes) }}</dd></div>
        <div><dt>Distance</dt><dd>{{ kilometres(trail.km) }} km</dd></div>
        <div><dt>Climb</dt><dd>{{ metres(climbOf(trail)) }} m</dd></div>
      </dl>

      <button type="button" class="hks-main mt-5 h-13 w-full" @click="emit('start')">Start hike</button>
    </section>
  </div>
</template>

<style>
.hke-start {
  color: var(--ui-text-inverted);
  background: var(--ui-text-highlighted);
  box-shadow: 0 0 0 3px var(--hk-map);
}

.hke-pin:has(:focus-visible) { outline: 2px solid var(--ui-text-highlighted); outline-offset: 4px; }

.hke-dot {
  color: transparent;
  background: var(--ui-text-highlighted);
  box-shadow: 0 0 0 10px var(--hk-map);
  scale: 0.27;
  transition: scale 0.5s cubic-bezier(0.2, 0.9, 0.2, 1), box-shadow 0.5s, background-color 0.3s, color 0.2s;
}
.hke-pin:hover .hke-dot { scale: 0.36; }
.hke-pin:has(:checked) .hke-dot { scale: 1; color: #fff; background: var(--hk-route); box-shadow: 0 0 0 3px var(--hk-map); }

/* A halo like on printed maps, so names read across the lines */
.hke-name {
  color: var(--ui-text-toned);
  -webkit-text-stroke: 5px var(--hk-map);
  paint-order: stroke fill;
  translate: -50% 13px;
  transition: translate 0.5s cubic-bezier(0.2, 0.9, 0.2, 1), color 0.2s;
}
.hke-pin:has(:checked) .hke-name { color: var(--ui-text-highlighted); translate: -50% -4px; }

.hke-sheet { box-shadow: 0 -1px 0 var(--ui-border), 0 -16px 32px -20px rgb(0 0 0 / 0.2); }
.hke-kept path { fill: currentColor; }

.hke-draw { stroke-dasharray: 1 1; animation: hke-draw 1.2s 0.1s cubic-bezier(0.5, 0, 0.2, 1) both; }
@keyframes hke-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
.hke-way-leave-active { transition: opacity 0.3s; }
.hke-way-leave-to { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .hke-dot, .hke-name { transition: none; }
  .hke-draw { animation: none; }
}
</style>
