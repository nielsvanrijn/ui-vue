<script setup lang="ts">
import { computed } from 'vue'
import HikeProfile from './HikeProfile.vue'
import HikeTerrain from './HikeTerrain.vue'
import { clock, kilometres, metres, topOf, type Trail } from './hikeData'

/** The phone of someone at home who follows the hike */
const props = defineProps<{
  time: string
  trail?: Trail
  part: number
  reached: number
  elevation: number
  paused: boolean
  atTop: boolean
  notes: { id: string, icon: string, title: string, text: string, time: string }[]
}>()

const status = computed(() => {
  const { trail, reached } = props
  if (!trail) return ''
  if (props.atTop) return `At the top since ${clock(trail.minutes)}`
  if (props.paused) return 'Taking a break'
  return reached ? `Past ${trail.stops[reached - 1]!.name}` : 'Just set out'
})
/** One hill in the wallpaper that grows with the hike */
const peaks = computed(() => props.reached ? [{ id: `hill-${props.reached}`, x: 236, y: 372, power: 0.7 + 0.4 * props.reached, size: 30 }] : [])
</script>

<template>
  <div class="hkn absolute inset-0 text-default">
    <HikeTerrain :width="375" :height="812" :seed="33" :density="11" :survey="false" :peaks="peaks" class="hkn-lines" />

    <div class="relative pt-20 text-center" aria-hidden="true">
      <p class="text-[19px]/6 font-medium text-highlighted">Saturday 14 June</p>
      <p class="mt-1 text-[88px]/22 font-semibold tracking-tighter text-highlighted tabular-nums">{{ time }}</p>
    </div>

    <TransitionGroup name="hkn-note" tag="div" class="absolute inset-x-3 bottom-9 flex flex-col gap-2.5">
      <div v-for="n in notes" :key="n.id" class="hkn-card flex items-center gap-3 rounded-[24px] p-3.5">
        <span class="hkn-icon grid size-10 shrink-0 place-items-center rounded-[11px]"><UIcon :name="n.icon" class="size-5" /></span>
        <p class="min-w-0 flex-1 text-[15px]/5">
          <span class="flex justify-between gap-2"><span class="font-semibold text-highlighted">{{ n.title }}</span><span class="text-[13px] text-muted tabular-nums">{{ n.time }}</span></span>
          <span class="block text-toned">{{ n.text }}</span>
        </p>
      </div>

      <div v-if="trail" key="live" class="hkn-card rounded-[24px] p-4">
        <div class="flex items-center gap-3">
          <span class="hkn-icon grid size-10 shrink-0 place-items-center rounded-[11px]"><UIcon :name="atTop ? 'i-lucide-flag' : 'i-lucide-mountain'" class="size-5" /></span>
          <p class="min-w-0 flex-1 text-[15px]/5">
            <span class="block truncate font-semibold text-highlighted">Mika on {{ trail.name }}</span>
            <span class="block truncate text-toned tabular-nums">{{ status }}</span>
          </p>
        </div>
        <HikeProfile :trail="trail" :part="part" class="mx-1 mt-4 h-14" />
        <p class="mt-3 flex justify-between text-[15px]/5 font-medium text-highlighted tabular-nums">
          <span>{{ metres(atTop ? topOf(trail) : elevation) }} m</span>
          <span>{{ atTop ? `${kilometres(trail.km)} km walked` : `${kilometres(trail.km * (1 - part))} km to go` }}</span>
        </p>
      </div>
    </TransitionGroup>
  </div>
</template>

<style>
.hkn { background: linear-gradient(180deg, #1b2c33 0%, #2a4038 46%, #16211a 100%); }
.hkn-lines { opacity: 0.3; --hk-ink: #cfe0c4; }
.hkn-card { background: rgb(18 24 20 / 0.72); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.08); backdrop-filter: blur(16px); }
.hkn-icon { color: #fff; background: var(--hk-route); }

.hkn-note-enter-active { transition: opacity 0.4s, translate 0.6s cubic-bezier(0.2, 0.9, 0.2, 1), scale 0.6s cubic-bezier(0.2, 0.9, 0.2, 1); }
.hkn-note-move { transition: transform 0.6s cubic-bezier(0.2, 0.9, 0.2, 1); }
.hkn-note-leave-active { position: absolute; inset-inline: 0; bottom: 0; transition: opacity 0.25s; }
.hkn-note-enter-from { opacity: 0; translate: 0 30px; scale: 0.94; }
.hkn-note-leave-to { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .hkn-note-enter-from { translate: none; scale: 1; }
  .hkn-note-move { transition: none; }
}
</style>
