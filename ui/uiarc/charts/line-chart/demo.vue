<script setup lang="ts">
import { computed, ref } from 'vue'
import DemoSegments from '../DemoSegments.vue'
import RollText from '../sparkline/RollText.vue'
import SplitNumber from '../split-bar/SplitNumber.vue'
import LineChart from './LineChart.vue'
import type { LineChartDatum } from './line'

const DAY = 86_400_000
const TODAY = Date.UTC(2026, 10, 29)
const SERIES = [
  { key: 'now', label: 'This year' },
  { key: 'before', label: 'Last year', dashed: true },
]
/** Visitors on a usual Sunday to Saturday; a weekend fills the halls */
const WEEK = [372, 148, 171, 214, 196, 238, 405]
/** Days back from today that broke the pattern, such as the museum night */
const EVENTS: Record<number, number> = { 22: 214, 41: 96, 42: 118, 43: 104, 75: -88 }
const text = (t: number, options: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString('en-US', { timeZone: 'UTC', ...options })

const DAYS = Array.from({ length: 90 }, (_, i) => {
  const back = 89 - i
  const t = TODAY - back * DAY
  const usual = WEEK[new Date(t).getUTCDay()]!
  return {
    back,
    t,
    key: new Date(t).toISOString().slice(0, 10),
    label: back ? text(t, { weekday: 'short', month: 'short', day: 'numeric' }) : `Today, ${text(t, { month: 'short', day: 'numeric' })}`,
    values: {
      now: Math.round(usual * (0.92 + i / 520 + Math.sin(i * 2.3) * 0.06) + (EVENTS[back] ?? 0)),
      before: Math.round(usual * (0.84 + i / 900 + Math.sin(i * 1.7 + 2) * 0.05)),
    },
  }
})
/** Which days get a name on the axis */
const NAMED: Record<string, (d: (typeof DAYS)[number]) => boolean> = {
  7: () => true,
  30: d => d.back % 7 === 0,
  90: d => new Date(d.t).getUTCDate() === 1,
}
const range = ref('30')
const data = computed<LineChartDatum[]>(() => DAYS.slice(-Number(range.value)).map(d => ({
  key: d.key,
  label: d.label,
  axisLabel: NAMED[range.value]!(d) ? text(d.t, { month: 'short', day: 'numeric' }) : undefined,
  values: d.values,
})))

const active = ref<LineChartDatum | null>(null)
const total = (key: string) => data.value.reduce((sum, d) => sum + (d.values[key] ?? 0), 0)
const headline = computed(() => active.value?.values.now ?? total('now'))
const growth = computed(() => (total('now') / total('before') - 1) * 100)
const grouped = (v: number) => v.toLocaleString('en-US')
</script>

<template>
  <section class="mx-auto grid w-full max-w-155 gap-4 rounded-3xl bg-default px-4.25 py-4.75 text-sm/[20.3px] tracking-[-0.07px] ring ring-default ring-inset sm:p-5.25">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h3 class="text-sm/[15.4px] font-medium tracking-[-0.42px] text-highlighted">
        Museum visitors
      </h3>
      <DemoSegments v-model="range" label="Range" :options="[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]" />
    </div>
    <div class="grid gap-1.5">
      <div>
        <p class="mb-2 text-xs/[17.4px] tracking-[-0.06px] text-muted">
          <RollText :text="active?.label ?? 'Total visitors'" :direction="1" whole />
        </p>
        <p class="text-2xl/none font-medium tracking-[-0.72px] text-highlighted">
          <span class="sr-only">{{ grouped(headline) }}</span>
          <SplitNumber class="flex" :value="headline" :text="grouped(headline)" aria-hidden="true" />
        </p>
      </div>
      <p class="text-xs/[17.4px]" :class="active ? 'text-muted' : 'text-(--arc-success)'">
        {{ active ? `${active.values.before} last year` : `+${growth.toFixed(1)}% vs the same ${range} days last year` }}
      </p>
    </div>
    <LineChart label="Museum visitors" :data="data" :series="SERIES" @active-change="(_, datum) => (active = datum)" />
  </section>
</template>
