<script setup lang="ts">
import { computed, ref } from 'vue'
import TokenForecast, { type ForecastEvent, type ForecastPoint } from './TokenForecast.vue'

// Weekly tokens since Jan 5, 2026 – the last one is the week of Oct 19
const USED = [
  1_550_000, 1_580_000, 1_600_000, 1_640_000, 1_660_000, 1_700_000, 1_720_000, 1_750_000, 1_800_000, 1_820_000,
  1_860_000, 1_900_000, 1_930_000, 1_960_000, 2_000_000, 2_040_000, 2_080_000, 2_100_000, 2_140_000, 2_180_000,
  2_220_000, 2_260_000, 2_300_000, 2_350_000, 2_400_000, 2_450_000, 2_500_000, 2_550_000, 2_620_000, 2_700_000,
  2_780_000, 2_860_000, 2_950_000, 3_050_000, 3_200_000, 3_500_000, 3_850_000, 4_100_000, 4_400_000, 5_200_000,
  6_100_000, 7_400_000,
]
// The ten weeks to the end of the year: forecast with its likely range
const AHEAD = [
  [7_900_000, 7_750_000, 8_100_000],
  [8_350_000, 8_010_000, 8_590_000],
  [8_450_000, 8_070_000, 8_970_000],
  [8_950_000, 8_310_000, 9_430_000],
  [9_000_000, 8_400_000, 9_840_000],
  [9_400_000, 8_500_000, 10_160_000],
  [9_450_000, 8_590_000, 10_530_000],
  [9_700_000, 8_540_000, 10_740_000],
  [9_650_000, 8_520_000, 11_050_000],
  [9_800_000, 8_380_000, 11_080_000],
] as const

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const START = Date.UTC(2026, 0, 5)
const WEEK = 7 * 24 * 3600 * 1000

const all: ForecastPoint[] = [...USED.map(v => ({ value: v })), ...AHEAD.map(([forecast, low, high]) => ({ forecast, low, high }))].map((p, i) => {
  const d = new Date(START + i * WEEK)
  const prev = new Date(START + (i - 1) * WEEK)
  return {
    ...p,
    label: `Week of ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`,
    tick: i === 0 || prev.getUTCMonth() !== d.getUTCMonth() ? MONTHS[d.getUTCMonth()] : undefined,
  }
})

const periods = [{ id: '6m', label: '6 months' }, { id: '12m', label: '12 months' }]
const period = ref('6m')
const points = computed(() => {
  const from = period.value === '6m' ? 26 : 0
  return all.slice(from).map((p, i) => (i === 0 ? { ...p, tick: MONTHS[new Date(START + (from + i) * WEEK).getUTCMonth()] } : p))
})
const events = computed<ForecastEvent[]>(() => [
  { at: points.value.findIndex(p => p.label === 'Week of Aug 17'), label: 'Claude added', logo: 'i-logos-claude-icon' },
  { at: points.value.findIndex(p => p.label === 'Week of Sep 21'), label: 'Codex added', logo: 'i-simple-icons-openai' },
])
</script>

<template>
  <div class="mx-auto w-full max-w-[568px] py-6">
    <TokenForecast
      v-model:period="period"
      title="Agent Token Forecast 2026"
      :periods="periods"
      :points="points"
      :events="events"
      used-label="Used this week"
      forecast-label="Forecast by year end"
    />
  </div>
</template>
