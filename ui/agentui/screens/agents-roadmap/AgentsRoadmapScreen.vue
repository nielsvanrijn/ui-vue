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
</script>

<script setup lang="ts">
import { computed, ref } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import type { ShellUser } from '../app-shell/shell'
import AgentRoadmap from '../../agents/agent-roadmap/AgentRoadmap.vue'
import { dayOf, HEALTH, healthOf, type RoadmapHealth, type RoadmapLane } from '../../agents/agent-roadmap/roadmap'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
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
const states = ref<RoadmapHealth[]>([])
const agents = ref<string[]>([])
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
function toggle<T>(list: T[], v: T) {
  return list.includes(v) ? list.filter(x => x !== v) : [...list, v]
}
function clear() {
  states.value = []
  agents.value = []
}
const filterLabel = computed(() => {
  if (!filterCount.value) return 'Filter'
  if (filterCount.value === 1) {
    if (states.value[0]) return HEALTH[states.value[0]].label
    return agentOptions.value.find(a => a.id === agents.value[0])?.name ?? 'Filter'
  }
  return `${filterCount.value} filters`
})
// Remount so bars grow in again for the narrowed set
const roadmapKey = computed(() => shown.value.map(l => l.id).join(','))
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
      <header class="flex h-8 shrink-0 items-center justify-between gap-3">
        <h1 class="text-[15px]/6 font-semibold text-(--as-strong)">
          Roadmap
        </h1>
        <span class="flex items-center">
          <UPopover :content="{ align: 'end' }" :ui="{ content: 'as-vars w-60 p-1.5' }">
            <button type="button" class="arp-ring as-card flex h-7 items-center gap-1.5 px-2.5 text-(--as-ink)" :class="filterCount ? 'rounded-l-md' : 'rounded-md'" :aria-label="filterCount ? `Filter: ${filterLabel}` : 'Filter'">
              <UIcon name="i-hugeicons-filter" class="size-3.5 text-(--as-muted)" />
              <span>{{ filterLabel }}</span>
              <UIcon v-if="!filterCount" name="i-hugeicons-arrow-down-01" class="size-3 text-(--as-muted)" />
            </button>
            <template #content>
              <div class="grid gap-0.5 text-[13px]" role="group" aria-label="Filter">
                <p class="px-2 pt-1 pb-0.5 text-xs font-medium text-muted">
                  State
                </p>
                <button
                  v-for="s in stateOptions"
                  :key="s"
                  type="button"
                  role="menuitemcheckbox"
                  class="flex h-8 items-center gap-2 rounded-md px-2 text-left hover:bg-elevated focus-visible:bg-elevated focus-visible:outline-none"
                  :aria-checked="states.includes(s)"
                  @click="states = toggle(states, s)"
                >
                  <span class="arp-health grid size-4 place-items-center rounded-full" :data-health="s"><UIcon :name="HEALTH[s].icon" class="size-2.5" /></span>
                  <span class="flex-1 text-highlighted">{{ HEALTH[s].label }}</span>
                  <UIcon v-if="states.includes(s)" name="i-hugeicons-tick-02" class="size-3.5 text-highlighted" />
                </button>
                <p class="px-2 pt-2 pb-0.5 text-xs font-medium text-muted">
                  Agent
                </p>
                <button
                  v-for="a in agentOptions"
                  :key="a.id"
                  type="button"
                  role="menuitemcheckbox"
                  class="flex h-8 items-center gap-2 rounded-md px-2 text-left hover:bg-elevated focus-visible:bg-elevated focus-visible:outline-none"
                  :aria-checked="agents.includes(a.id)"
                  @click="agents = toggle(agents, a.id)"
                >
                  <span class="size-2 rounded-full" :style="{ background: a.color }" aria-hidden="true" />
                  <span class="flex-1 text-highlighted">{{ a.name }}</span>
                  <UIcon v-if="agents.includes(a.id)" name="i-hugeicons-tick-02" class="size-3.5 text-highlighted" />
                </button>
                <button v-if="filterCount" type="button" class="mt-1 h-8 rounded-md px-2 text-left text-muted hover:bg-elevated hover:text-highlighted" @click="clear">
                  Clear filter
                </button>
              </div>
            </template>
          </UPopover>
          <button v-if="filterCount" type="button" class="arp-ring as-card grid h-7 w-6 place-items-center rounded-r-md text-(--as-muted) hover:text-(--as-ink)" aria-label="Clear filter" @click="clear">
            <UIcon name="i-hugeicons-multiplication-sign" class="size-3" />
          </button>
        </span>
      </header>

      <section class="arp-board -mx-7 min-h-0 flex-1 overflow-y-auto" aria-label="Roadmap">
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
          :key="roadmapKey"
          :lanes="shown"
          :from="from"
          :to="to"
          :today="today"
          :on-action="onAction"
          @open="emit('open', $event)"
        />
      </section>
    </div>
  </AppShell>
</template>

<style>
/* The roadmap fills the page edge to edge: no card of its own */
.arp-board .rmp { --rmp-card: var(--as-main); }
.arp-board .rmp-frame { border-radius: 0; box-shadow: none; }
.arp-board .rmp-frame > div > div > div:first-child::before {
  content: "";
  position: absolute;
  inset: 0 0 auto;
  height: 64px;
  background: var(--as-tray);
  box-shadow: inset 0 -0.5px 0 var(--as-line), 0 -0.5px 0 var(--as-line);
}
.arp-board .rmp-frame > div > div > div:first-child > span[class*="bg-[var(--rmp-card)]"] { background: var(--as-tray); }
.arp-health[data-health="on-track"] { color: #1e8a4f; background: rgb(95 200 138 / 0.18); }
.arp-health[data-health="at-risk"] { color: #d9650b; background: rgb(242 138 46 / 0.16); }
.arp-health[data-health="off-track"] { color: #c4320a; background: rgb(229 72 77 / 0.12); }
.arp-health[data-health="waiting"] { color: #0070d6; background: rgb(1 144 254 / 0.1); }
.arp-health[data-health="done"] { color: #5b5bd6; background: rgb(91 91 214 / 0.14); }
.arp-ring:focus { outline: none; }
.arp-ring:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
</style>
