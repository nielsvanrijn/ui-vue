<script setup lang="ts">
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import TrendChart, { TREND_STEPS_FINE, type TrendSeries } from '../../data-display/trend-chart/TrendChart.vue'

defineProps<{
  label: string
  value: string
  /** The change, already formatted ("$7.9k") */
  delta?: string
  /** Which way the change went */
  trend?: 'up' | 'down'
  /** A rise is bad news */
  lowerIsBetter?: boolean
  labels: string[]
  tooltipLabels?: string[]
  series: TrendSeries[]
  format?: (n: number) => string
  /** Plot height in px */
  height?: number
  footer?: string
  loading?: boolean
}>()
</script>

<template>
  <section class="anl-card anl-chart" :aria-busy="loading || undefined">
    <div class="anl-chart__body">
      <p class="anl-chart__label">
        {{ label }}
      </p>
      <template v-if="loading">
        <Skeleton :width="96" :height="24" :radius="6" class="mt-1.5" />
        <Skeleton :width="120" :height="20" :radius="5" class="mt-2" />
        <Skeleton :height="(height ?? 152) + 24" :radius="6" class="mt-3" />
      </template>
      <template v-else>
        <p class="anl-chart__value">
          {{ value }}
        </p>
        <p v-if="delta" class="mt-1 flex h-5">
          <span class="anl-badge" :data-good="(trend === 'down') === !!lowerIsBetter || undefined">
            <svg width="7" height="7" viewBox="0 0 8 8" aria-hidden="true" :class="trend === 'down' && '-scale-y-100'"><path d="M4 1.2 7.2 6.4H.8L4 1.2Z" fill="currentColor" /></svg>
            <span aria-hidden="true">{{ delta }}</span>
            <span class="sr-only">{{ trend === 'down' ? 'down' : 'up' }} {{ delta }}</span>
          </span>
        </p>
        <TrendChart
          class="mt-3"
          :label="label"
          :labels="labels"
          :tooltip-labels="tooltipLabels"
          :series="series"
          :format="format"
          :height="height"
          :steps="TREND_STEPS_FINE"
          axis
        />
      </template>
    </div>
    <footer v-if="footer" class="anl-chart__foot">
      <Skeleton v-if="loading" :width="96" :height="8" :radius="4" class="my-1" />
      <template v-else>
        {{ footer }}
      </template>
    </footer>
  </section>
</template>

<style>
.anl-card {
  min-width: 0;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
:where(.dark, [data-theme="dark"]) .anl-chart {
  background: #1c1c1e;
}
.anl-chart {
  display: flex;
  flex-direction: column;
  font-size: 13px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
}
.anl-chart__body {
  flex: 1;
  padding: 14px 16px 16px;
}
.anl-chart__label {
  overflow: hidden;
  color: var(--as-text);
  white-space: nowrap;
  text-overflow: ellipsis;
}
.anl-chart__value {
  margin-top: 2px;
  color: var(--as-strong);
  font-size: 24px;
  font-weight: 500;
  line-height: 32px;
  letter-spacing: -0.01em;
}
.anl-chart__foot {
  padding: 10px 16px;
  border-top: 1px solid var(--as-line);
  color: var(--as-muted);
  font-size: 12px;
  line-height: 16px;
}
.anl-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 20px;
  padding: 0 6px;
  border-radius: 5px;
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  color: #c4320a;
  background: color-mix(in srgb, #f04438 10%, transparent);
}
.anl-badge[data-good] {
  color: #1e8a4f;
  background: rgba(95, 200, 138, 0.1);
}
:where(.dark, [data-theme="dark"]) .anl-badge {
  color: #ff7b72;
  background: rgba(255, 123, 114, 0.12);
}
:where(.dark, [data-theme="dark"]) .anl-badge[data-good] {
  color: #5fc88a;
  background: rgba(125, 207, 159, 0.12);
}
</style>
