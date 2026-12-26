<script lang="ts">
import type { ShellNavItem } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Overview', icon: 'i-hugeicons-dashboard-square-01' },
  { label: 'Agents', icon: 'i-hugeicons-user-multiple' },
  { label: 'Roadmap', icon: 'i-hugeicons-calendar-03' },
  { label: 'Executions', icon: 'i-hugeicons-play-circle' },
  { label: 'Workflows', icon: 'i-hugeicons-flow-connection' },
]
const STATES: RoadmapHealth[] = ['on-track', 'at-risk', 'off-track', 'waiting', 'done']
// The filter's state dots, as on the original
const STATE_DOT: Record<RoadmapHealth, string> = { 'on-track': '#1e8a4f', 'at-risk': '#f28a2e', 'off-track': '#c4320a', 'waiting': '#b25e00', 'done': '#0070d6' }
</script>

<script setup lang="ts">
import { computed, ref } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import type { ShellUser } from '../app-shell/shell'
import AgentRoadmap from '../../agents/agent-roadmap/AgentRoadmap.vue'
import { dayOf, HEALTH, healthOf, type RoadmapHealth, type RoadmapLane } from '../../agents/agent-roadmap/roadmap'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import FilterMenu from '../../inputs/filter-menu/FilterMenu.vue'
import type { FilterValue } from '../../inputs/filter-menu/FilterMenu.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'

const props = withDefaults(defineProps<{
  lanes: RoadmapLane[]
  from?: string
  to?: string
  today?: string
  /** Shows a button in the card of a lane that needs you */
  onAction?: (lane: RoadmapLane) => void
  loading?: boolean
  empty?: boolean
  workspace?: string
  user?: ShellUser
  active?: string
}>(), { from: '2026-05-25', to: '2026-07-05', today: '2026-06-09', active: 'Roadmap' })

const emit = defineEmits<{
  open: [lane: RoadmapLane]
  navigate: [label: string]
}>()

const todayDay = computed(() => dayOf(props.today) ?? 0)
const health = (l: RoadmapLane) => healthOf(l, todayDay.value)
const lanes = computed(() => (props.empty ? [] : props.lanes))

// Filter: states and agents; only the ones that occur are offered
const filter = ref<FilterValue>({})
const states = computed(() => (filter.value.state ?? []) as RoadmapHealth[])
const agents = computed(() => filter.value.agent ?? [])
const stateOptions = computed(() => STATES.filter(s => lanes.value.some(l => health(l) === s)))
const agentOptions = computed(() => {
  const seen = new Map<string, RoadmapLane['agent']>()
  for (const l of lanes.value) if (!seen.has(l.agent.id)) seen.set(l.agent.id, l.agent)
  return [...seen.values()]
})
const filterCount = computed(() => states.value.length + agents.value.length)
const shown = computed(() => lanes.value.filter(l =>
  (!states.value.length || states.value.includes(health(l)))
  && (!agents.value.length || agents.value.includes(l.agent.id))))
const filterGroups = computed(() => [
  { id: 'state', label: 'State', options: stateOptions.value.map(s => ({ id: s, label: HEALTH[s].label, color: STATE_DOT[s] })) },
  { id: 'agent', label: 'Agent', options: agentOptions.value.map(a => ({ id: a.id, label: a.name, color: a.color })) },
])
function clear() {
  filter.value = {}
}
const filterLabel = computed(() => {
  if (!filterCount.value) return 'Filter'
  if (filterCount.value === 1) {
    if (states.value[0]) return HEALTH[states.value[0]].label
    return agentOptions.value.find(a => a.id === agents.value[0])?.name ?? 'Filter'
  }
  return `${filterCount.value} filters`
})
</script>

<template>
  <AppShell
    :active="active"
    :workspace="workspace"
    :user="user"
    :nav="NAV"
    :side-cards="false"
    @navigate="emit('navigate', $event)"
  >
    <div class="arp flex h-full min-h-0 flex-col gap-4 px-7 pt-5">
      <header class="arp-head flex h-8 shrink-0 items-center justify-between gap-3">
        <h1 class="text-[15px]/6 font-semibold text-(--as-strong)">
          Roadmap
        </h1>
        <span class="flex items-center">
          <UPopover :content="{ align: 'end', sideOffset: 6 }" :ui="{ content: 'as-vars arp-pop-in bg-transparent shadow-none ring-0' }">
            <button type="button" class="arp-ring as-card flex h-7 items-center gap-1.5 px-2.5 text-(--as-ink)" :class="filterCount ? 'rounded-l-md' : 'rounded-md'" :aria-label="filterCount ? `Filter: ${filterLabel}` : 'Filter'">
              <UIcon name="i-hugeicons-filter" class="size-3.5 text-(--as-muted)" />
              <span>{{ filterLabel }}</span>
              <UIcon v-if="!filterCount" name="i-hugeicons-arrow-down-01" class="size-3 text-(--as-muted)" />
            </button>
            <template #content>
              <FilterMenu v-model="filter" :groups="filterGroups" title="Filter" :default-open="['state', 'agent']" :hints="false" />
            </template>
          </UPopover>
          <button v-if="filterCount" type="button" class="arp-ring as-card grid h-7 w-6 place-items-center rounded-r-md text-(--as-muted) hover:text-(--as-ink)" aria-label="Clear filter" @click="clear">
            <UIcon name="i-hugeicons-multiplication-sign" class="size-3" />
          </button>
        </span>
      </header>

      <section class="-mx-7 min-h-0 flex-1 overflow-y-auto [--rmp-surface:var(--as-main)]" aria-label="Roadmap">
        <div v-if="loading" class="grid gap-7 px-6 pt-20" aria-busy="true">
          <span v-for="i in 7" :key="i" class="grid gap-2" :style="{ paddingLeft: `${(i * 53) % 300}px` }">
            <Skeleton :width="160 + (i * 37) % 90" :height="10" />
            <Skeleton :width="120 + (i * 71) % 320" :height="24" :radius="4" />
          </span>
        </div>
        <div v-else-if="!lanes.length" class="grid h-full place-items-center pb-16">
          <EmptyState bare icon="i-hugeicons-calendar-03" title="Nothing planned yet" text="Work your agents take on for days or weeks shows up here, day by day." class="max-w-[360px]" />
        </div>
        <div v-else-if="!shown.length" class="grid h-full place-items-center pb-16">
          <EmptyState bare icon="i-hugeicons-filter" title="No work matches" text="Nothing on the roadmap fits this filter." class="max-w-[360px]">
            <template #action>
              <UButton label="Clear filter" color="neutral" variant="outline" size="sm" @click="clear" />
            </template>
          </EmptyState>
        </div>
        <AgentRoadmap
          v-else
          :lanes="shown"
          :from="from"
          :to="to"
          :today="today"
          :day-width="32"
          header="sticky"
          frameless
          :on-action="onAction"
          @open="emit('open', $event)"
        />
      </section>
    </div>
  </AppShell>
</template>

<style>
.arp-ring { transition: box-shadow 140ms, color 140ms; }
.arp-ring:focus { outline: none; }
/* The filter opens like the original and closes at once */
.arp-pop-in[data-state="open"] { animation: arp-pop-open 220ms cubic-bezier(0.22, 1, 0.36, 1); }
.arp-pop-in[data-state="closed"] { animation: none; }
@keyframes arp-pop-open { from { opacity: 0; transform: scale(0.96) translateY(-4px); } }
.arp-ring:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
/* Narrow shell: tighter page, the title clear of the sidebar button */
.as-root[data-narrow] .arp { padding: 16px 16px 0; }
.as-root[data-narrow] .arp > section { margin-inline: -16px; }
.as-root[data-narrow] .arp-head { padding-left: 36px; }
</style>
