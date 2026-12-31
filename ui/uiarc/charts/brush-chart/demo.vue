<script setup lang="ts">
import { computed, ref } from 'vue'
import BrushChart from './BrushChart.vue'
import { DAY } from './brush'
import type { Span } from './brush'

const LAST = Date.UTC(2026, 10, 29)
const DAYS = 730
const FIRST = LAST - (DAYS - 1) * DAY

const EVENTS = [
  { date: Date.UTC(2025, 3, 22), label: 'Lockers', description: 'Pick-up lockers in 40 towns', lift: 2.1 },
  { date: Date.UTC(2025, 8, 9), label: 'Storm', description: 'Two depots closed for a day', lift: 0.42 },
  { date: Date.UTC(2026, 0, 13), label: 'Rates', description: 'New prices for small parcels', lift: 0.9 },
  { date: Date.UTC(2026, 5, 2), label: 'App', description: 'Follow a parcel on the map', lift: 1.6 },
  { date: Date.UTC(2026, 7, 18), label: 'Festival', description: 'Delivery to the camp sites', lift: 1.45 },
]
/** Parcels on an average weekday: [day, thousands] */
const COURSE = [[0, 4.4], [140, 5.9], [160, 7.2], [205, 9.6], [280, 10.4], [320, 10.2], [360, 11.8], [410, 12.4], [540, 13.8], [560, 15.2], [620, 17.6], [660, 17.1], [690, 17.9], [730, 20.2]] as const

function courseAt(day: number) {
  const i = Math.max(1, COURSE.findIndex(([d]) => d > day))
  const [d0, v0] = COURSE[i - 1]!
  const [d1, v1] = COURSE[i]!
  return v0 + ((v1 - v0) * (day - d0)) / (d1 - d0)
}
const data = Array.from({ length: DAYS }, (_, i) => {
  const date = FIRST + i * DAY
  const weekend = [0, 6].includes(new Date(date).getUTCDay())
  const noise = Math.sin(i * 12.9898) * 43758.5453
  const wobble = 1 + (noise - Math.floor(noise) - 0.5) * 0.06
  // An event fades out over the days after it
  const event = EVENTS.find(e => date >= e.date && date < e.date + 5 * DAY)
  const lift = event ? 1 + (event.lift - 1) * (1 - (date - event.date) / (5 * DAY)) : 1
  return { date, value: Math.round(courseAt(i) * 1000 * (weekend ? 0.73 : 1) * wobble * lift) }
})

const PRESETS = [{ label: '30D', value: '30' }, { label: '90D', value: '90' }, { label: '1Y', value: '365' }, { label: 'All', value: String(DAYS) }]
const spanOf = (days: string): Span => [LAST - (Number(days) - 1) * DAY, LAST]

const range = ref<Span>(spanOf('90'))
const preset = computed({
  get: () => PRESETS.find(p => spanOf(p.value).every((t, i) => Math.abs(t - range.value[i]!) < DAY / 2))?.value ?? '',
  set: days => (range.value = spanOf(days)),
})

const meta = computed(() => {
  const [start, end] = range.value
  const shown = data.filter(d => d.date >= start && d.date <= end)
  const average = Math.round(shown.reduce((sum, d) => sum + d.value, 0) / (shown.length || 1))
  const years = new Date(start).getUTCFullYear() !== new Date(end).getUTCFullYear()
  const day = (t: number) => new Date(t).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }) + (years ? `, ${new Date(t).getUTCFullYear() % 100}` : '')
  return `${average.toLocaleString('en-US')} daily · ${day(start)} – ${day(end)}`
})
</script>

<template>
  <div class="mx-auto grid w-full max-w-163.5 gap-4.5 rounded-3xl bg-default px-4 py-4.5 ring ring-default ring-inset sm:p-5.25">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="tracking-[-0.005em]">
        <p class="text-sm/[1.1] font-medium tracking-[-0.02em] text-highlighted">
          Daily parcels sent
        </p>
        <p class="mt-0.5 text-xs/[1.45] text-muted tabular-nums">
          {{ meta }}
        </p>
      </div>
      <UTabs
        v-model="preset"
        :items="PRESETS"
        :content="false"
        aria-label="Range"
        :ui="{
          root: 'w-auto',
          list: 'w-auto gap-0.5 rounded-[14px] bg-muted p-1 dark:bg-muted/60 ring ring-default ring-inset',
          trigger: 'h-7.5 grow-0 rounded-[10px] px-3 py-0 text-[13px] tracking-[-0.005em] focus-visible:outline-(--arc-accent) data-[state=active]:text-(--arc-link) pointer-coarse:h-11',
          indicator: preset ? 'inset-y-1 rounded-[10px] bg-default shadow-none ring ring-default ring-inset duration-240 ease-(--arc-ease-spring)' : 'hidden',
        }"
      />
    </div>
    <BrushChart v-model:range="range" :data="data" :annotations="EVENTS" label="Daily parcels sent" unit="parcels" />
  </div>
</template>
