<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import DotMatrixLoader from './DotMatrixLoader.vue'
import type { DotMatrixState, DotMatrixVariant } from './patterns'

const VARIANTS: { id: DotMatrixVariant, label: string }[] = [
  { id: 'wave', label: 'Wave' },
  { id: 'ripple', label: 'Ripple' },
  { id: 'snake', label: 'Snake' },
  { id: 'bars', label: 'Bars' },
  { id: 'spin', label: 'Spin' },
]
const MODES = ['Loading', 'Progress', 'Success', 'Error'] as const
type Mode = typeof MODES[number]

/** What Replay plays: milliseconds and the progress or result from then on */
const PLAYS: Record<Mode, [at: number, to: number | DotMatrixState][]> = {
  Loading: [],
  Progress: [[900, 0.07], [1300, 0.18], [1750, 0.31], [2500, 0.38], [2900, 0.54], [3300, 0.66], [3900, 0.81], [4300, 0.92], [4800, 1], [5300, 'success']],
  Success: [[1500, 'success']],
  Error: [[800, 0.09], [1200, 0.24], [1700, 0.4], [2300, 0.47], [3000, 'error']],
}

const mode = ref<Mode>('Loading')
const state = ref<DotMatrixState>('loading')
const progress = ref<number>()
const round = ref(0)

let timers: ReturnType<typeof setTimeout>[] = []
function stop() {
  timers.forEach(clearTimeout)
  timers = []
}
function play(plan: [number, number | DotMatrixState][]) {
  stop()
  state.value = 'loading'
  progress.value = undefined
  timers = plan.map(([at, to]) => setTimeout(() => {
    if (typeof to === 'number') progress.value = to
    else state.value = to
  }, at))
}
function pick(to: Mode) {
  mode.value = to
  if (to === 'Progress') return play(PLAYS.Progress)
  stop()
  if (to === 'Loading') progress.value = undefined
  state.value = to === 'Loading' ? 'loading' : to === 'Success' ? 'success' : 'error'
}
function replay() {
  round.value++
  play(PLAYS[mode.value])
}

/* The highlight glides to the picked button */
const buttons = useTemplateRef<HTMLElement[]>('buttons')
const mark = ref<{ x: number, width: number }>()
function place() {
  const el = buttons.value?.[MODES.indexOf(mode.value)]
  if (el) mark.value = { x: el.offsetLeft, width: el.offsetWidth }
}
watch(mode, () => nextTick(place))
let sizes: ResizeObserver | undefined
onMounted(() => {
  sizes = new ResizeObserver(place)
  buttons.value?.forEach(el => sizes!.observe(el))
})
onBeforeUnmount(() => {
  stop()
  sizes?.disconnect()
})
</script>

<template>
  <div class="@container mx-auto w-full max-w-140">
    <div class="flex flex-col gap-3">
      <div class="flex flex-wrap items-center justify-center gap-2 @min-[30rem]:justify-between">
        <div class="relative flex gap-0.5 rounded-[14px] border border-default/60 p-0.75" role="group" aria-label="Loader state">
          <span
            v-if="mark"
            class="absolute inset-y-0.75 left-0 rounded-[10px] border border-default/60 bg-default transition-[width,translate] duration-360 ease-(--arc-ease-spring) motion-reduce:transition-none"
            :style="{ width: `${mark.width}px`, translate: `${mark.x}px 0` }"
          />
          <button
            v-for="m in MODES"
            :key="m"
            ref="buttons"
            type="button"
            class="relative h-7.5 cursor-pointer rounded-[10px] px-3 text-[13px] font-medium text-muted outline-offset-1 outline-(--arc-accent)/72 transition-colors hover:text-highlighted focus-visible:outline-2 aria-pressed:text-(--arc-link)"
            :aria-pressed="mode === m"
            @click="pick(m)"
          >
            {{ m }}
          </button>
        </div>
        <button
          type="button"
          class="flex h-8 cursor-pointer items-center gap-2 rounded-[13px] border border-default/60 bg-default px-3 text-[13px] font-medium text-highlighted outline-offset-2 outline-(--arc-accent)/72 transition hover:bg-elevated focus-visible:outline-2 active:scale-97"
          @click="replay"
        >
          <UIcon name="i-lucide-rotate-ccw" class="size-4 [--icon-stroke:1.6]" />
          Replay
        </button>
      </div>

      <ul :key="round" class="-mb-px grid grid-cols-5">
        <li
          v-for="(v, i) in VARIANTS"
          :key="v.id"
          class="flex flex-col items-center gap-3 border-default/10 px-0.5 pt-6 pb-3.5 not-last:border-r @min-[30rem]:gap-3.5 @min-[30rem]:px-1 @min-[30rem]:pt-8 @min-[30rem]:pb-5"
        >
          <DotMatrixLoader
            class="dmx-demo"
            :variant="v.id"
            :state="state"
            :progress="progress"
            :size="56"
            label="Sending photos"
            success-label="Photos sent"
            error-label="Photos not sent"
            :decorative="i > 0"
          />
          <span class="text-xs/[17.4px] font-medium text-toned">{{ v.label }}</span>
        </li>
      </ul>

      <p class="flex h-5 items-center justify-center text-xs text-muted tabular-nums" aria-hidden="true">
        {{ state === 'success' ? 'Sent' : state === 'error' ? 'Not sent' : progress === undefined ? 'Sending' : `${Math.round(progress * 100)}%` }}
      </p>
    </div>
  </div>
</template>

<style>
@container (max-width: 29.99rem) {
  .dmx-demo { width: 40px !important; height: 40px !important; }
}
</style>
