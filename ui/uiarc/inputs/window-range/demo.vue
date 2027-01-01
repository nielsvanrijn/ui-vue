<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useOnScreen, useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import WindowRange from './WindowRange.vue'
import type { Range } from './window'

const DAY = 86_400_000
const FIRST = Date.UTC(2026, 4, 1)
const DAYS = 182
const LAST = DAYS - 1
const PRESETS = [7, 30, 90]

const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const formatDay = (i: number) => day.format(FIRST + i * DAY)
const TICKS = [5, 6, 7, 8, 9].map(month => ({
  value: (Date.UTC(2026, month, 1) - FIRST) / DAY,
  label: new Date(Date.UTC(2026, month, 1)).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }),
}))

/** Passengers per day: quiet Mondays and Tuesdays, and a tall ships week in August that keeps people coming */
const riders = shallowRef(Array.from({ length: DAYS }, (_, i) => {
  const noise = Math.sin(i * 12.9898) * 43758.5453
  const quiet = [1, 2].includes(new Date(FIRST + i * DAY).getUTCDay())
  const ships = i - 101
  const level = 1750 + i * 6.2 + (ships >= 0 ? 560 + 1900 * Math.exp(-ships / 4.5) : 0)
  return Math.round(level * (quiet ? 0.79 : 1) * (1 + (noise - Math.floor(noise) - 0.5) * 0.09)) - (i === LAST ? 1900 : 0)
}))

const range = ref<Range>([DAYS - 30, LAST])
const days = computed(() => range.value[1] - range.value[0] + 1)
const isPreset = (n: number) => range.value[1] === LAST && days.value === n

const sum = (from: number, to: number) => riders.value.slice(from, to).reduce((a, b) => a + b, 0)
const total = computed(() => sum(range.value[0], range.value[1] + 1))
const trend = computed(() => {
  const from = range.value[0] - days.value
  return from < 0 ? undefined : (total.value / sum(from, range.value[0]) - 1) * 100
})

const card = useTemplateRef<HTMLElement>('card')
const onScreen = useOnScreen(card)

// The total counts towards its new value
const COUNT = stiffnessFor(0.24)
const shown = ref(total.value)
let at = total.value
let speed = 0
const counting = ref(false)
watch(total, () => {
  counting.value = !matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!counting.value) shown.value = at = total.value
})
useTicker(card, (ms) => {
  [at, speed] = pull(at, speed, total.value, COUNT, Math.min(ms, 64))
  if (Math.abs(total.value - at) < 0.5 && Math.abs(speed) < 20) {
    at = total.value
    counting.value = false
  }
  shown.value = Math.round(at)
}, { active: counting })

// Today still goes on
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => watch(onScreen, (on) => {
  clearInterval(timer)
  if (on) timer = setInterval(() => {
    const today = riders.value[LAST]!
    if (today < 3000) riders.value = [...riders.value.slice(0, LAST), today + 3 + Math.floor(Math.random() * 40)]
  }, 2200)
}, { immediate: true }))
onBeforeUnmount(() => clearInterval(timer))

// The pill glides after a click, not on load or on a resize
const track = useTemplateRef<HTMLElement>('track')
const pill = ref<Record<string, string>>()
const glide = ref(false)
function place() {
  const el = track.value?.querySelector<HTMLElement>('[aria-pressed="true"]')
  // Without a match it fades out where it was
  pill.value = el ? { width: `${el.offsetWidth}px`, transform: `translateX(${el.offsetLeft}px)` } : pill.value && { ...pill.value, opacity: '0' }
}
watch(range, (_, before) => {
  glide.value = before[1] === LAST && PRESETS.includes(before[1] - before[0] + 1)
  place()
}, { flush: 'post' })
onMounted(place)
</script>

<template>
  <section ref="card" class="mx-auto grid w-full max-w-163.5 gap-4 rounded-3xl bg-default p-4.25 tracking-[-0.005em] ring ring-default ring-inset sm:gap-4.5 sm:p-4.75 sm:pt-5.25">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div class="grid gap-0.5">
        <span class="text-[13px]/[1.45] text-toned">Ferry passengers</span>
        <span class="text-2xl/[1.1] font-medium tracking-[-0.03em] text-highlighted tabular-nums">{{ shown.toLocaleString('en-US') }}</span>
        <span class="flex items-center gap-1 text-xs/[1.45] text-muted">
          <template v-if="trend !== undefined">
            <UIcon :name="trend < 0 ? 'i-hugeicons-trade-down' : 'i-hugeicons-trade-up'" class="size-4" :class="trend < 0 ? 'text-(--arc-danger)' : 'text-(--arc-success)'" />
            <span class="font-medium tabular-nums" :class="trend < 0 ? 'text-(--arc-danger)' : 'text-(--arc-success)'">{{ trend < 0 ? '−' : '+' }}{{ Math.abs(trend).toFixed(1) }}%</span>
            vs previous {{ days }} days
          </template>
          <template v-else>No earlier data</template>
        </span>
      </div>
      <div ref="track" class="relative isolate flex rounded-full bg-elevated/80 p-0.75 dark:bg-elevated/60" role="group" aria-label="Quick ranges">
        <span
          class="absolute inset-y-0.75 left-0 -z-10 rounded-full bg-default shadow-(--arc-shadow-resting) ring ring-default motion-reduce:transition-none"
          :class="[glide && 'transition-[width,transform] duration-240 ease-(--arc-ease-spring)', !pill && 'opacity-0']"
          :style="pill"
          aria-hidden="true"
        />
        <button
          v-for="n in PRESETS"
          :key="n"
          type="button"
          class="relative h-7.5 min-w-11 cursor-pointer rounded-full px-3 text-[13px]/[1.45] transition-colors duration-140 focus-visible:outline-2 focus-visible:outline-(--arc-accent) pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2 pointer-coarse:after:inset-x-0"
          :class="isPreset(n) ? 'text-(--arc-link)' : 'text-toned hover:text-highlighted'"
          :aria-pressed="isPreset(n)"
          @click="range = [DAYS - n, LAST]"
        >
          {{ n }}d
        </button>
      </div>
    </div>
    <WindowRange
      v-model:value="range"
      label="Report dates"
      :data="riders"
      :min-span="6"
      :format="formatDay"
      :format-span="span => `${span + 1} days`"
      :ticks="TICKS"
      :height="144"
      live
    />
  </section>
</template>
