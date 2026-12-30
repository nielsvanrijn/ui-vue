<script setup lang="ts">
import { change, formatValue, gateLabel, passes, type ArlMetric, type ArlRelease } from './releases'

// The counts come as functions, so that only this table follows them
defineProps<{
  base: ArlRelease
  next: ArlRelease
  metrics: ArlMetric[]
  runs: () => { stable: number, canary: number }
  shown: (m: ArlMetric) => number
}>()
</script>

<template>
  <section class="grid" aria-label="Compared with the live version">
    <div class="arl-mcols h-7 items-center px-2.5 text-right text-[11.5px] text-(--as-faint)">
      <span class="text-left">Metric</span><span :title="base.version">{{ base.version }}</span><span :title="next.version">{{ next.version }}</span><span>Change</span><span class="arl-gate-col">Gate</span>
    </div>
    <div class="arl-mcols arl-mrow h-10 items-center rounded-lg px-2.5 text-right">
      <span class="text-left text-(--as-ink)">Runs</span>
      <span class="text-(--as-muted) tabular-nums">{{ runs().stable.toLocaleString('en-US') }}</span>
      <span class="font-medium text-(--as-ink) tabular-nums">{{ runs().canary.toLocaleString('en-US') }}</span>
      <span /><span class="arl-gate-col" />
    </div>
    <div v-for="m in metrics" :key="m.id" class="arl-mcols arl-mrow h-10 items-center rounded-lg px-2.5 text-right">
      <span class="truncate text-left text-(--as-ink)">{{ m.label }}</span>
      <span class="text-(--as-muted) tabular-nums">{{ formatValue(m, m.stable) }}</span>
      <span class="font-medium text-(--as-ink) tabular-nums">{{ formatValue(m, shown(m)) }}</span>
      <span><span class="arl-tone inline-flex h-5 items-center rounded-md px-[7px] text-[11.5px] font-medium tabular-nums" :data-tone="change(m, shown(m)).tone">{{ change(m, shown(m)).text }}</span></span>
      <span class="arl-gate-col arl-gate text-xs tabular-nums" :data-ok="passes(m, shown(m))">{{ gateLabel(m) }}</span>
    </div>
  </section>
</template>
