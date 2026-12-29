<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import AppShell from '../../../agentui/screens/app-shell/AppShell.vue'
import type { ShellGroup, ShellNavItem } from '../../../agentui/screens/app-shell/shell'
import Button from '../../../agentui/buttons/button/Button.vue'
import TrendChart from '../../../agentui/data-display/trend-chart/TrendChart.vue'
import EmptyState from '../../../agentui/feedback/empty-state/EmptyState.vue'
import AgentCard from './AgentCard.vue'
import ApprovalQueue from './ApprovalQueue.vue'
import ReleasePanel from './ReleasePanel.vue'
import { BUDGET, RELEASE, SAMPLES, SAMPLE_SECONDS, ago, duration, money, type Scenario } from './data'
import { useOps } from './useOps'

const props = withDefaults(defineProps<{
  /** Start with an agent stuck in a loop, with that agent already frozen, or with nothing wrong */
  scenario?: Scenario
  workspace?: string
}>(), { scenario: 'runaway', workspace: 'Fernhill' })

const HOME = 'Operations'
const page = ref(HOME)
const shell = useTemplateRef<InstanceType<typeof AppShell>>('shell')
const ops = useOps(props.scenario, () => shell.value?.$el)
const { now, live, spent, release, approvals, agents, rate, usual, samples, log } = ops

const nav = computed<ShellNavItem[]>(() => [
  { label: HOME, icon: 'i-hugeicons-dashboard-square-01' },
  { label: 'Agents', icon: 'i-hugeicons-ai-user' },
  { label: 'Runs', icon: 'i-hugeicons-task-daily-01' },
  { label: 'Customers', icon: 'i-hugeicons-user-multiple' },
])
const groups: ShellGroup[] = [{
  label: 'Teams',
  items: [
    { label: 'Support', icon: 'i-hugeicons-folder-01' },
    { label: 'Engineering', icon: 'i-hugeicons-folder-01' },
    { label: 'Revenue', icon: 'i-hugeicons-folder-01' },
  ],
}]

/* ---------- Spend ---------- */

const labels = Array.from({ length: SAMPLES }, (_, i) => {
  const s = (SAMPLES - 1 - i) * SAMPLE_SECONDS
  return s === 0 ? 'Now' : i === 0 ? '2 min ago' : s === 60 || s === 58 ? '1 min ago' : `${s} s ago`
})
const series = computed(() => [
  { label: 'All agents', values: samples.value },
  { label: 'Usual', values: samples.value.map(() => usual), previous: true },
])
const CHART = 212
const PEAK = 75
// Constant, so the chart does not start over on every render
const TICKS = [0, 25, 50, PEAK]
const perHour = (n: number) => `${money(n)} / hour`
const factor = computed(() => rate.value / usual)
const high = computed(() => factor.value > 1.25)
const runway = computed(() => (BUDGET - spent.value) / rate.value)
const budgetLine = computed(() => rate.value < 0.5
  ? 'Nothing is being spent'
  : runway.value > 24 ? 'Lasts more than a day at this rate' : `Used up in ${duration(runway.value)} at this rate`)

/* ---------- Freezing ---------- */

const timers = new Set<ReturnType<typeof setTimeout>>()
function later(fn: () => void, ms: number) {
  const t = setTimeout(() => {
    timers.delete(t)
    fn()
  }, ms)
  timers.add(t)
}
onBeforeUnmount(() => timers.forEach(clearTimeout))

const announce = ref('')
const frozen = computed(() => agents.value.filter(a => a.phase === 'frozen'))
const allFrozen = computed(() => frozen.value.length === agents.value.length)

function freeze(id: string) {
  ops.freeze(id)
  announce.value = `${ops.agent(id).name} is frozen`
}
function resume(id: string) {
  ops.resume(id)
  announce.value = `${ops.agent(id).name} is running again`
}
function toggleAll() {
  const thaw = allFrozen.value
  agents.value.forEach((a, i) => later(() => (thaw ? resume(a.id) : freeze(a.id)), i * 110))
}

/* ---------- Release ---------- */

const cards = new Map<string, InstanceType<typeof AgentCard>>()
function setCard(id: string, el: unknown) {
  if (el) cards.set(id, el as InstanceType<typeof AgentCard>)
  else cards.delete(id)
}
const panel = ref<InstanceType<typeof ReleasePanel>>()
const rollout = ref<'ready' | 'deploying' | 'live'>('ready')
const updated = computed(() => agents.value.filter(a => a.release === RELEASE).length)
const held = computed(() => agents.value.filter(a => a.phase === 'frozen' && a.release !== RELEASE).map(a => a.name))

/** The release jumps from agent to agent; frozen ones keep theirs until they are resumed */
function deploy() {
  rollout.value = 'deploying'
  const step = 420
  agents.value.forEach((a, i) => later(() => {
    if (ops.update(a.id)) cards.get(a.id)?.charge()
  }, 600 + i * step))
  later(() => {
    release.value = RELEASE
    // An agent resumed halfway still gets it
    for (const a of agents.value) ops.update(a.id)
    rollout.value = 'live'
    panel.value?.discharge()
    ops.note('You', `deployed release ${RELEASE}`)
  }, 600 + agents.value.length * step)
}
function rollback() {
  release.value = RELEASE - 1
  for (const a of agents.value) a.release = RELEASE - 1
  rollout.value = 'ready'
  ops.note('You', `rolled back to release ${RELEASE - 1}`)
}
</script>

<template>
  <AppShell
    ref="shell"
    :active="page"
    :workspace="workspace"
    :nav="nav"
    :groups="groups"
    :side-cards="false"
    :sidebar-width="{ default: 232 }"
    @navigate="page = $event"
  >
    <div v-if="page !== HOME" class="grid h-full place-items-center px-6">
      <EmptyState :title="page" text="This page isn’t part of the demo." class="max-w-[420px]">
        <template #action>
          <Button size="sm" variant="secondary" @click="page = HOME">
            Back to {{ HOME }}
          </Button>
        </template>
      </EmptyState>
    </div>

    <div v-else class="agd @container relative flex min-h-full flex-col overflow-clip">
      <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>
      <header class="agd-head flex h-12 shrink-0 items-center gap-2 px-5">
        <h1 class="m-0 mr-auto truncate text-[13px]/5 font-medium text-(--as-ink)">
          {{ HOME }}
        </h1>
        <Button variant="ghost" :icon="live ? 'i-lucide-pause' : 'i-lucide-play'" :title="live ? 'Hold the numbers still' : 'Follow live again'" :aria-label="live ? 'Pause updates' : 'Resume updates'" @click="live = !live">
          <span class="hidden @lg:inline">{{ live ? 'Pause updates' : 'Resume updates' }}</span>
        </Button>
        <Button variant="secondary" :icon="allFrozen ? 'i-lucide-play' : 'i-lucide-snowflake'" @click="toggleAll">
          {{ allFrozen ? 'Resume all' : 'Freeze all' }}
        </Button>
      </header>

      <div class="agd-body grid flex-1 grid-cols-1 gap-x-8 gap-y-9 px-5 pt-3 pb-12 @4xl:grid-cols-[minmax(0,1fr)_328px]">
        <div class="flex min-w-0 flex-col gap-7">
          <!-- Spend -->
          <section class="grid gap-x-8 gap-y-5 @2xl:grid-cols-[212px_minmax(0,1fr)]" aria-labelledby="agd-spend">
            <div class="flex flex-col">
              <h2 id="agd-spend" class="m-0 text-[13px]/5 font-medium text-(--as-ink)">
                Spend
              </h2>
              <p class="m-0 mt-1.5 text-[28px]/9 font-medium tracking-[-0.02em] text-(--as-strong) tabular-nums">
                {{ money(rate) }}<span class="text-[13px] font-normal tracking-normal text-(--as-muted)"> / hour</span>
              </p>
              <p class="m-0 text-[13px]/5" :class="high ? 'text-error' : 'text-(--as-text)'">
                {{ high ? `${factor.toFixed(1)}× the usual ${money(usual)}` : `Usually ${money(usual)}` }}
              </p>
              <div class="mt-6 @2xl:mt-auto">
                <p class="m-0 text-[13px]/5 text-(--as-ink) tabular-nums">
                  {{ money(spent) }} <span class="text-(--as-muted)">of ${{ BUDGET }} today</span>
                </p>
                <div class="agd-meter mt-2 h-1.5 overflow-hidden rounded-full" role="meter" aria-label="Today’s budget used" :aria-valuenow="Math.round(spent)" aria-valuemin="0" :aria-valuemax="BUDGET">
                  <div class="h-full rounded-full" :style="{ width: `${Math.min(100, spent / BUDGET * 100)}%` }" />
                </div>
                <p class="m-0 mt-2 text-xs/4.5 text-(--as-text) tabular-nums">
                  {{ budgetLine }}
                </p>
              </div>
            </div>
            <div class="relative min-w-0">
              <span class="pointer-events-none absolute left-9 text-[11px]/4 text-(--as-muted)" :style="{ top: `${CHART * (1 - usual / PEAK) - 18}px` }" aria-hidden="true">Usual</span>
              <TrendChart
                :labels="labels"
                :series="series"
                variant="area"
                :height="CHART"
                :ticks="TICKS"
                :format="perHour"
                :axis-format="n => `$${n}`"
                label="Spend per hour over the last two minutes, all agents against the usual"
              />
            </div>
          </section>

          <!-- Agents -->
          <section class="grid gap-2.5" aria-labelledby="agd-agents">
            <h2 id="agd-agents" class="m-0 flex h-5 items-center gap-1.5 text-[13px]/5 font-medium text-(--as-ink)">
              Agents <span class="font-normal text-(--as-muted) tabular-nums">{{ agents.length }}{{ frozen.length ? `, ${frozen.length} frozen` : '' }}</span>
            </h2>
            <ul class="m-0 grid list-none grid-cols-1 gap-x-4 gap-y-5 p-0 @xl:grid-cols-3">
              <li v-for="(a, i) in agents" :key="a.id" class="min-w-0" :class="{ '@xl:col-span-2': i === 0 }">
                <AgentCard :ref="el => setCard(a.id, el)" :agent="a" :wide="i === 0" @freeze="freeze(a.id)" @resume="resume(a.id)" />
              </li>
            </ul>
          </section>
        </div>

        <div class="flex min-w-0 flex-col gap-7">
          <ApprovalQueue :approvals="approvals" :name-of="id => ops.agent(id).name" @decide="ops.decide" />

          <ReleasePanel ref="panel" class="agd-rule pt-5" :state="rollout" :done="updated" :total="agents.length" :held="held" @deploy="deploy" @rollback="rollback" />

          <section class="agd-rule flex min-h-40 flex-1 basis-0 flex-col pt-5" aria-labelledby="agd-log">
            <h2 id="agd-log" class="m-0 h-5 shrink-0 text-[13px]/5 font-medium text-(--as-ink)">
              Activity
            </h2>
            <div class="agd-log relative mt-2 min-h-0 flex-1 overflow-y-auto" tabindex="0" role="region" aria-labelledby="agd-log">
              <ol class="m-0 list-none p-0 @4xl:absolute @4xl:inset-x-0 @4xl:top-0">
                <li v-for="e in log" :key="e.id" class="agd-entry flex gap-3 py-[5px] text-[12.5px]/[18px]">
                  <p class="m-0 min-w-0 flex-1 text-(--as-text)">
                    <span class="text-(--as-ink)">{{ e.who }}</span> {{ e.text }}
                  </p>
                  <span class="shrink-0 text-(--as-muted) tabular-nums">{{ ago(now - e.at) }}</span>
                </li>
              </ol>
            </div>
          </section>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<style>
.agd-rule { border-top: 1px solid var(--as-line); }
.agd-meter { background: var(--as-chip-hover); }
.agd-meter > div { background: var(--as-strong); transition: width 0.4s; }
.agd-log { mask-image: linear-gradient(#000 calc(100% - 28px), transparent); }
.agd-entry { animation: agd-entry 0.4s cubic-bezier(0.22, 1, 0.36, 1) both; }
@keyframes agd-entry { from { opacity: 0; transform: translateY(-6px); } }
.as-root[data-narrow] .agd-head { padding-left: calc(20px + var(--as-lead, 0px)); }
@media (prefers-reduced-motion: reduce) {
  .agd-entry { animation: none; }
  .agd-meter > div { transition: none; }
}
</style>
