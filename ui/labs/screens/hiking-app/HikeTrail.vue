<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import Starlight from '../../effects/starlight/Starlight.vue'
import HikeProfile from './HikeProfile.vue'
import HikeTerrain from './HikeTerrain.vue'
import { climbOf, clock, duration, HIKE, kilometres, metres, topOf, type Trail } from './hikeData'
import { placeOn } from './hikeRoute'

const props = defineProps<{
  trail: Trail
  /** How far along the trail, 0–1 */
  part: number
  /** Number of stops reached */
  reached: number
  elevation: number
  paused: boolean
  atTop: boolean
  greeted: boolean
}>()
const emit = defineEmits<{ pause: [on: boolean], end: [], save: [], greet: [] }>()

const SCREEN = 812
const asking = ref(false)
const panel = useTemplateRef<HTMLElement>('panel')
const crown = useTemplateRef<HTMLElement[]>('crown')
const stars = useTemplateRef<InstanceType<typeof Starlight>>('stars')

const you = computed(() => placeOn(props.trail.route, props.part))
/** The map glides along under the walker, until there is no more map above */
const camera = computed(() => -Math.max(0, Math.min(HIKE.h - SCREEN, you.value.y - 330)))
const spots = computed(() => props.trail.stops.map(s => ({ ...s, ...placeOn(props.trail.route, s.part) })))
const peaks = computed(() => spots.value.slice(0, props.reached).map(s => ({ id: s.name, x: s.x, y: s.y, power: s.power, size: 40 })))

const next = computed(() => props.trail.stops[props.reached])
const last = computed(() => props.trail.stops[props.reached - 1])
/** Just arrived somewhere: the card names the place for a moment */
const here = computed(() => !!last.value && props.part - last.value.part < 0.004)
const ahead = computed(() => next.value ? Math.max(0, (next.value.part - props.part) * props.trail.km) : 0)
const cue = computed(() => props.trail.cues[props.reached])
const distance = (km: number) => km >= 0.995 ? `${kilometres(km)} km` : `${Math.max(10, Math.round(km * 100) * 10)} m`

function ask(on: boolean) {
  asking.value = on
  emit('pause', on)
}

// The button that had the focus is gone after a change of panel
const view = computed(() => props.atTop ? 'top' : asking.value ? 'ask' : 'walk')
const focus = () => panel.value?.querySelector<HTMLElement>(`[data-hkw-focus="${view.value}"]`)?.focus({ preventScroll: true })
watch(view, async () => {
  await nextTick()
  focus()
}, { flush: 'post' })

let timer: ReturnType<typeof setTimeout> | undefined
watch(() => props.atTop, (on) => {
  if (!on) return
  asking.value = false
  // The stars wait until the peak stands
  timer = setTimeout(() => {
    const on = crown.value?.[0]
    if (!on) return
    // The centre, or it would start under the last press
    const r = on.getBoundingClientRect()
    stars.value?.trigger({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, { target: on })
  }, 1300)
})
onMounted(focus)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="hkw absolute inset-0 overflow-hidden">
    <div class="hkw-map absolute inset-0">
      <div class="absolute inset-0" :style="{ transform: `translateY(${camera}px)` }">
        <HikeTerrain :width="HIKE.w" :height="HIKE.h" :seed="trail.seed" :density="HIKE.density" :peaks="peaks">
          <svg class="hkw-over pointer-events-none absolute inset-0 size-full" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path :d="trail.route.path" stroke="var(--hk-map)" stroke-width="9" />
            <path :d="trail.route.path" stroke="var(--hk-route)" stroke-width="3" stroke-dasharray="0.5 7" />
            <path :d="trail.route.path" pathLength="1" stroke="var(--hk-route)" stroke-width="4.5" :stroke-dasharray="`${part} 2`" />
          </svg>

          <ol class="hkw-over">
            <li v-for="(s, i) in spots" :key="s.name" class="absolute" :style="{ left: `${s.x}px`, top: `${s.y}px` }">
              <span class="hkw-stop absolute grid size-10 -translate-1/2 place-items-center rounded-full" :class="{ 'hkw-passed': i < reached }">
                <UIcon :name="s.icon" class="size-4.5" />
              </span>
              <!-- The stars keep clear of the name, the flag and the height under it -->
              <span v-if="i === spots.length - 1" ref="crown" class="absolute -top-11 -left-12 h-22 w-24 rounded-full" />
              <span class="hkw-name absolute text-[13px]/5 font-semibold whitespace-nowrap">{{ s.name }}</span>
            </li>
          </ol>

          <Transition name="hkw-you">
            <span v-if="!atTop" class="hkw-you hkw-over absolute size-0" :style="{ transform: `translate(${you.x}px, ${you.y}px)` }" aria-hidden="true">
              <span class="hkw-cone absolute size-20 -translate-1/2" :style="{ rotate: `${you.heading}deg` }" />
              <span class="hkw-me absolute size-5 -translate-1/2 rounded-full" />
            </span>
          </Transition>
        </HikeTerrain>
      </div>
    </div>

    <Transition name="hkw-cue">
      <div v-if="!atTop" class="hkw-card hkw-cue absolute inset-x-3 top-12 z-10 grid rounded-[22px] bg-default p-2.5 pr-4">
        <Transition name="hks-swap">
          <div v-if="here && last" key="here" class="col-start-1 row-start-1 flex items-center gap-3">
            <span class="hkw-turn hkw-there grid size-12 shrink-0 place-items-center rounded-2xl"><UIcon name="i-lucide-check" class="size-6" /></span>
            <p class="min-w-0">
              <span class="block truncate text-base/5.5 font-semibold text-highlighted">{{ last.name }}</span>
              <span class="block text-sm/5 text-muted tabular-nums">{{ metres(last.elevation) }} m, take a breath</span>
            </p>
          </div>
          <div v-else-if="next && cue" :key="reached" class="col-start-1 row-start-1 flex items-center gap-3">
            <span class="hkw-turn grid size-12 shrink-0 place-items-center rounded-2xl"><UIcon :name="cue.icon" class="size-6" /></span>
            <p class="min-w-0">
              <span class="block truncate text-base/5.5 font-semibold text-highlighted">{{ cue.text }}</span>
              <span class="block truncate text-sm/5 text-muted tabular-nums">{{ next.name }} in {{ distance(ahead) }}</span>
            </p>
          </div>
        </Transition>
      </div>
    </Transition>

    <div ref="panel" class="hkw-panel absolute inset-x-0 bottom-0 z-10 grid items-end">
      <Transition name="hkw-panel">
        <section v-if="view === 'walk'" key="walk" class="hkw-sheet col-start-1 row-start-1 rounded-t-[28px] bg-default px-5 pt-5 pb-10" aria-label="Your hike">
          <div class="flex items-end justify-between">
            <p>
              <span class="block text-[13px]/4 text-muted">Elevation</span>
              <span class="mt-1 block text-[40px]/10 font-semibold tracking-tight text-highlighted tabular-nums">{{ metres(elevation) }}<span class="ml-1 text-xl font-medium tracking-normal text-muted">m</span></span>
            </p>
            <dl class="hks-stats flex gap-6 text-right">
              <div><dt>Walking</dt><dd>{{ duration(trail.minutes * part) }}</dd></div>
              <div><dt>To go</dt><dd>{{ kilometres(trail.km * (1 - part)) }} km</dd></div>
            </dl>
          </div>
          <HikeProfile :trail="trail" :part="part" stops class="mt-4 h-16" />
          <div class="mt-5 grid grid-cols-2 gap-2.5">
            <button type="button" class="hks-soft h-13" @click="ask(true)">End hike</button>
            <button type="button" data-hkw-focus="walk" class="hks-main h-13" @click="emit('pause', !paused)">
              <UIcon :name="paused ? 'i-lucide-play' : 'i-lucide-pause'" class="size-5" />{{ paused ? 'Carry on' : 'Pause' }}
            </button>
          </div>
        </section>

        <section v-else-if="view === 'ask'" key="ask" class="hkw-sheet col-start-1 row-start-1 rounded-t-[28px] bg-default px-5 pt-6 pb-10" aria-label="End hike">
          <h2 class="text-[22px]/7 font-semibold tracking-tight text-highlighted">Turn back here?</h2>
          <p class="mt-1 text-[15px]/5.5 text-muted">The {{ distance(trail.km * part) }} you walked will be in your logbook.</p>
          <div class="mt-5 grid grid-cols-2 gap-2.5">
            <button type="button" class="hks-soft h-13" @click="emit('end')">End hike</button>
            <button type="button" data-hkw-focus="ask" class="hks-main h-13" @click="ask(false)">Keep going</button>
          </div>
        </section>

        <section v-else key="top" class="hkw-sheet col-start-1 row-start-1 rounded-t-[28px] bg-default px-5 pt-6 pb-10" aria-label="You made it">
          <h2 data-hkw-focus="top" tabindex="-1" class="text-[28px]/8 font-semibold tracking-tight text-highlighted outline-none">You made it</h2>
          <p class="mt-1 text-[15px]/5.5 text-muted tabular-nums">{{ trail.name }}, {{ metres(topOf(trail)) }} m, at {{ clock(trail.minutes) }}</p>
          <dl class="hks-stats mt-5 grid grid-cols-3">
            <div><dt>Walking</dt><dd>{{ duration(trail.minutes) }}</dd></div>
            <div><dt>Distance</dt><dd>{{ kilometres(trail.km) }} km</dd></div>
            <div><dt>Climb</dt><dd>{{ metres(climbOf(trail)) }} m</dd></div>
          </dl>
          <div class="mt-6 grid gap-2.5">
            <button type="button" class="hks-main h-13" @click="emit('save')">Save to logbook</button>
            <button type="button" class="hks-soft h-13" :disabled="greeted" @click="emit('greet')">
              <UIcon :name="greeted ? 'i-lucide-check' : 'i-lucide-send'" class="size-5" />{{ greeted ? 'Sent to Noor' : 'Tell Noor' }}
            </button>
          </div>
        </section>
      </Transition>
    </div>

    <Starlight ref="stars" preset="constellation" :spread="0" :intensity="1.4" class="pointer-events-none absolute! inset-0 z-20 flex!" aria-hidden="true">
      <span class="size-full" />
    </Starlight>
    <p class="sr-only" role="status">{{ atTop ? `You reached ${trail.name}, ${metres(topOf(trail))} metres` : last ? `${last.name} reached` : `Hike to ${trail.name} started` }}</p>
  </div>
</template>

<style>
.hkw-card { box-shadow: 0 0 0 1px var(--ui-border), 0 14px 32px -14px rgb(0 0 0 / 0.28); }

.hkw-turn { color: var(--ui-text-highlighted); background: var(--ui-bg-elevated); }
.hkw-there { color: #fff; background: var(--hk-route); }

.hkw-stop {
  color: var(--ui-text-toned);
  background: var(--hk-map);
  box-shadow: inset 0 0 0 2px var(--ui-text-toned), 0 0 0 3px var(--hk-map);
  transition: color 0.3s, background-color 0.4s, box-shadow 0.4s;
}
.hkw-passed { color: #fff; background: var(--hk-route); box-shadow: inset 0 0 0 0 transparent, 0 0 0 3px var(--hk-map); }

.hkw-name {
  bottom: 24px;
  color: var(--ui-text-highlighted);
  -webkit-text-stroke: 5px var(--hk-map);
  paint-order: stroke fill;
  translate: -50% 0;
}

.hkw-me { background: var(--hk-route); box-shadow: 0 0 0 3.5px #fff, 0 3px 10px 2px rgb(0 0 0 / 0.35); }
.hkw-cone {
  background: radial-gradient(closest-side, var(--hk-route), transparent);
  clip-path: polygon(50% 50%, 20% 0, 80% 0);
  opacity: 0.55;
}
.hkw-you-leave-active { transition: opacity 0.4s; }
.hkw-you-leave-to { opacity: 0; }

.hkw-cue-leave-active { transition: translate 0.5s cubic-bezier(0.5, 0, 0.8, 0.4), opacity 0.4s 0.1s; }
.hkw-cue-leave-to { translate: 0 -120px; opacity: 0; }

.hkw-sheet { box-shadow: 0 -1px 0 var(--ui-border), 0 -16px 32px -20px rgb(0 0 0 / 0.2); }

.hkw-panel-enter-active { transition: translate 0.6s 0.15s cubic-bezier(0.2, 0.9, 0.2, 1); }
.hkw-panel-leave-active { transition: translate 0.35s cubic-bezier(0.4, 0, 0.8, 0.5); }
.hkw-panel-enter-from, .hkw-panel-leave-to { translate: 0 100%; }
</style>
