<script setup lang="ts">
import ToolActivity, { type ToolActivityProps } from '../../agents/tool-activity/ToolActivity.vue'
import AgentTimeSplit, { type AgentTimeSplitProps } from '../../agents/agent-time-split/AgentTimeSplit.vue'
import TokenBudget, { type TokenBudgetProps } from '../../agents/token-budget/TokenBudget.vue'
import LatencyRange, { type LatencyRangeProps } from '../../agents/latency-range/LatencyRange.vue'
import RunTransit, { type RunTransitProps } from '../../agents/run-transit/RunTransit.vue'
import RunWindow, { type RunWindowProps } from '../../agents/run-window/RunWindow.vue'

export interface AgentOverviewProps {
  /** Heading above the cards, e.g. the agent's name */
  title?: string
  /** A quiet line under the heading, e.g. "This week" */
  subtitle?: string
  activity?: ToolActivityProps
  timeSplit?: AgentTimeSplitProps
  budget?: TokenBudgetProps
  latency?: LatencyRangeProps
  transit?: RunTransitProps
  window?: RunWindowProps
}

defineProps<AgentOverviewProps>()
</script>

<template>
  <section class="aov @container flex w-full min-w-0 flex-col gap-4" :aria-label="title ?? 'Agent overview'">
    <header v-if="title" class="min-w-0">
      <h2 class="m-0 truncate text-[15px] leading-5 font-medium text-highlighted">{{ title }}</h2>
      <p v-if="subtitle" class="m-0 mt-0.5 truncate text-xs leading-4 text-muted">{{ subtitle }}</p>
    </header>
    <div class="aov-grid grid gap-3">
      <!-- Fixed order: what it did, what it costs, what's next. A card left out takes no room. -->
      <div v-if="activity" class="aov-cell min-w-0"><ToolActivity v-bind="activity" /></div>
      <div v-if="timeSplit" class="aov-cell min-w-0"><AgentTimeSplit v-bind="timeSplit" /></div>
      <div v-if="budget" class="aov-cell min-w-0"><TokenBudget v-bind="budget" /></div>
      <div v-if="latency" class="aov-cell min-w-0"><LatencyRange v-bind="latency" /></div>
      <div v-if="transit" class="aov-cell min-w-0"><RunTransit v-bind="transit" /></div>
      <div v-if="window" class="aov-cell min-w-0"><RunWindow v-bind="window" /></div>
    </div>
  </section>
</template>

<style>
.aov-grid { grid-template-columns: minmax(0, 1fr); }
@container (min-width: 720px) {
  .aov-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
/* Every card fills its cell so the rows line up; the body under the header takes the rest */
.aov-cell > * { display: flex; flex-direction: column; height: 100%; max-width: none; }
.aov-cell > * > :last-child { flex: 1 1 auto; }
.aov-cell > .ats > .ats-well { display: flex; flex: 1 1 auto; flex-direction: column; }
.aov-cell > .ats > .ats-well > :last-child { flex: 1 1 auto; }
</style>
