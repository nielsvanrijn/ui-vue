<script setup lang="ts">
import { computed, reactive, toRaw, useId } from 'vue'
import TrendChart, { TREND_STEPS_FINE, type TrendSeries } from '../../data-display/trend-chart/TrendChart.vue'
import { kfmt, type ChartFocus } from '../ai-chat-revenue/analyst'
import { leverSaves, movedLevers, planTotals, usd, type PlanChart } from './spend'

const props = withDefaults(defineProps<{
  plan: PlanChart
  caption?: string
}>(), {
  caption: 'Monthly AI spend · today\'s path against the plan',
})
const emit = defineEmits<{ ask: [question: string, focus: ChartFocus] }>()

const uid = useId()
const values = reactive<Record<string, number>>(Object.fromEntries(props.plan.levers.map(l => [l.id, l.value])))
movedLevers.set(toRaw(props.plan), values)
const totals = computed(() => planTotals(props.plan, values))
const pct = computed(() => Math.round((totals.value.saved / props.plan.now) * 100))
const active = computed(() => props.plan.levers.filter(l => leverSaves(l, values[l.id]) > 0).length)

const series = computed<TrendSeries[]>(() => [
  { label: 'With the plan', values: totals.value.planned.map(v => v / 1000), color: 'var(--ac-accent)' },
  { label: 'Today\'s path', values: totals.value.path.map(v => v / 1000), color: 'var(--ac-prev)', previous: true },
])
const axisK = (n: number) => (n ? `$${Math.round(n)}K` : '$0')

const saveText = (id: string) => {
  const l = props.plan.levers.find(x => x.id === id)!
  const v = leverSaves(l, values[id])
  return v > 0 ? `−${usd(v)}` : '—'
}
const fill = (id: string, max = 100) => `${((values[id] ?? 0) / max) * 100}%`

function turnIntoRules() {
  const months = props.plan.months
  emit('ask', 'Turn the plan into rules', {
    chart: props.plan,
    from: months[0] ?? '',
    to: months.at(-1) ?? '',
    label: 'The plan',
    detail: `−${usd(totals.value.saved)} · ${active.value} change${active.value === 1 ? '' : 's'} · ${usd(totals.value.withPlan)} a month`,
  })
}
</script>

<template>
  <div class="ac-plan flex flex-col gap-3">
    <div class="ac-kpis">
      <div class="ac-kpi ac-rise">
        <span class="truncate text-xs leading-4 text-(--ac-muted)">Now</span>
        <span class="truncate text-xl leading-7 font-medium tabular-nums">{{ usd(plan.now) }}</span>
        <span class="text-xs leading-4 text-(--ac-faint)">a month</span>
      </div>
      <div class="ac-kpi ac-rise">
        <span class="truncate text-xs leading-4 text-(--ac-muted)">With the plan</span>
        <span :key="usd(totals.withPlan)" class="spp-roll truncate text-xl leading-7 font-medium tabular-nums">{{ usd(totals.withPlan) }}</span>
        <span class="text-xs leading-4 text-(--ac-faint)">a month</span>
      </div>
      <div class="ac-kpi ac-rise">
        <span class="truncate text-xs leading-4 text-(--ac-muted)">You save</span>
        <span :key="usd(totals.saved)" class="spp-roll truncate text-xl leading-7 font-medium tabular-nums">{{ usd(totals.saved) }}</span>
        <span class="text-xs leading-4 tabular-nums" :data-tone="pct > 0 ? 'good' : undefined">−{{ pct }}% a month</span>
      </div>
    </div>

    <div class="spp-levers ac-panel" role="group" aria-label="What to change">
      <div v-for="l in plan.levers" :key="l.id" class="spp-lever" :data-kind="l.kind">
        <div class="flex min-w-0 flex-col">
          <label :for="`${uid}-${l.id}`" class="spp-label">{{ l.label }}</label>
          <span class="spp-detail">{{ l.detail }}</span>
        </div>
        <span class="spp-save tabular-nums" :data-off="!values[l.id] || undefined">{{ saveText(l.id) }}</span>
        <button
          v-if="l.kind === 'switch'"
          :id="`${uid}-${l.id}`"
          type="button"
          role="switch"
          class="spp-switch"
          :aria-checked="!!values[l.id]"
          :aria-description="`saves ${usd(leverSaves(l, 1))} a month`"
          @click="values[l.id] = values[l.id] ? 0 : 1"
        >
          <span aria-hidden="true" />
        </button>
        <span v-else class="spp-range-wrap">
          <input
            :id="`${uid}-${l.id}`"
            v-model.number="values[l.id]"
            type="range"
            class="spp-range"
            min="0"
            :max="l.max ?? 100"
            step="5"
            :style="{ '--spp-fill': fill(l.id, l.max ?? 100) }"
            :aria-valuetext="`${values[l.id]}% – saves ${usd(leverSaves(l, values[l.id]))} a month`"
          >
          <span class="spp-range-value tabular-nums">{{ values[l.id] }}%</span>
        </span>
      </div>
    </div>

    <figure class="ac-panel m-0 flex flex-col gap-2.5 rounded-[14px] px-3.5 pt-3.5 pb-2.5">
      <figcaption class="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[12.5px] text-(--ac-muted)">
        <span class="min-w-0">{{ caption }}</span>
        <span class="flex shrink-0 items-center gap-3 text-xs" aria-hidden="true">
          <span class="inline-flex items-center gap-1.5"><i class="ac-swatch" data-dashed />Today's path</span>
          <span class="inline-flex items-center gap-1.5"><i class="ac-swatch" />With the plan</span>
        </span>
      </figcaption>
      <TrendChart
        variant="area"
        zero
        :height="170"
        :labels="plan.months"
        :series="series"
        :format="kfmt"
        :axis-format="axisK"
        :steps="TREND_STEPS_FINE"
        :label="caption"
      />
    </figure>

    <div class="flex items-center justify-between gap-x-4 gap-y-2 px-0.5">
      <span class="text-(--ac-muted)">
        Over {{ plan.months.length }} months: <b class="font-medium text-(--ac-text) tabular-nums">{{ usd(totals.plannedSum) }}</b> instead of {{ usd(totals.pathSum) }}
      </span>
      <button type="button" class="spp-apply" :disabled="!active" @click="turnIntoRules">Turn into rules</button>
    </div>
  </div>
</template>

<style>
.ac-plan .ac-kpis [data-tone="good"] { color: var(--ac-good); }
.spp-levers { display: flex; flex-direction: column; padding: 4px 16px; border-radius: 14px; }
.spp-lever { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px 16px; padding: 14px 0; }
.spp-lever[data-kind="switch"] { grid-template-columns: minmax(0, 1fr) auto 30px; }
.spp-lever + .spp-lever { box-shadow: inset 0 0.5px 0 0 rgba(0, 0, 0, 0.09); }
.dark .spp-lever + .spp-lever { box-shadow: inset 0 0.5px 0 0 rgba(255, 255, 255, 0.09); }
.spp-label { color: var(--ac-text); font-size: 13.5px; font-weight: 500; line-height: 20px; }
.spp-detail { color: var(--ac-muted); font-size: 12.5px; line-height: 18px; }
.spp-save { color: var(--ac-good); font-weight: 500; text-align: end; }
.spp-save[data-off] { color: var(--ac-faint); }
.spp-range-wrap { display: flex; grid-column: 1 / -1; align-items: center; gap: 12px; }
.spp-range-value { width: 36px; flex-shrink: 0; color: var(--ac-muted); font-size: 12.5px; text-align: end; }
.spp-range {
  flex: 1;
  min-width: 0;
  height: 20px;
  margin: 0;
  background: transparent;
  cursor: pointer;
  appearance: none;
}
.spp-range::-webkit-slider-runnable-track {
  height: 3px;
  border-radius: 2px;
  background: linear-gradient(to right, var(--ac-accent) var(--spp-fill), var(--ac-fill-strong, rgba(127, 127, 127, 0.28)) var(--spp-fill));
}
.spp-range::-moz-range-track { height: 3px; border-radius: 2px; background: var(--ac-fill-strong, rgba(127, 127, 127, 0.28)); }
.spp-range::-moz-range-progress { height: 3px; border-radius: 2px; background: var(--ac-accent); }
.spp-range::-webkit-slider-thumb {
  width: 16px;
  height: 16px;
  margin-top: -6.5px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.12), 0 1px 3px rgba(0, 0, 0, 0.3);
  appearance: none;
  transition: transform 140ms;
}
.spp-range::-moz-range-thumb { width: 16px; height: 16px; border: 0; border-radius: 50%; background: #fff; box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.12), 0 1px 3px rgba(0, 0, 0, 0.3); }
.spp-range:active::-webkit-slider-thumb { transform: scale(1.1); }
.spp-range:focus-visible { outline: none; }
.spp-range:focus-visible::-webkit-slider-thumb { box-shadow: 0 0 0 2px var(--ac-panel), 0 0 0 4px var(--ac-accent); }
.spp-range:focus-visible::-moz-range-thumb { box-shadow: 0 0 0 2px var(--ac-panel), 0 0 0 4px var(--ac-accent); }
.spp-switch { position: relative; width: 30px; height: 18px; border-radius: 9px; background: var(--ac-fill-strong, rgba(127, 127, 127, 0.28)); cursor: pointer; transition: background-color 160ms; }
.spp-switch > span { position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2); transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1); }
.spp-switch[aria-checked="true"] { background: var(--ac-accent); }
.spp-switch[aria-checked="true"] > span { transform: translateX(12px); }
.spp-switch:focus-visible, .spp-apply:focus-visible { outline: 2px solid var(--ac-accent); outline-offset: 2px; }
.spp-apply { height: 30px; padding: 0 14px; border-radius: 9px; background: var(--ac-text); color: var(--ac-panel); font-weight: 500; cursor: pointer; transition: opacity 140ms; }
.spp-apply:hover { opacity: 0.88; }
.spp-roll { display: block; animation: spp-roll 260ms cubic-bezier(0.23, 1, 0.32, 1) both; }
@keyframes spp-roll { from { opacity: 0.3; transform: translateY(4px); } }
.spp-apply:disabled { opacity: 0.4; cursor: default; }
@media (pointer: coarse) {
  .spp-range { height: 32px; }
  .spp-range::-webkit-slider-thumb { width: 24px; height: 24px; margin-top: -10.5px; }
}
@media (prefers-reduced-motion: reduce) {
  .spp-switch, .spp-switch > span, .spp-range::-webkit-slider-thumb { transition: none; }
  .spp-roll { animation: none; }
}
</style>
